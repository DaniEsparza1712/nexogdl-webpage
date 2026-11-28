/// <reference path="../pb_data/types.d.ts" />

function trimSlash(value) {
  return String(value || "").replace(/\/+$/, "")
}

function headerValue(headers, name) {
  if (!headers) return ""
  return headers[name] || headers[name.toLowerCase()] || ""
}

function useSandbox(token) {
  if (String(token).indexOf("TEST-") === 0) return true
  return String($os.getenv("MP_SANDBOX") || "").toLowerCase() === "true"
}

function checkoutUrl(token, preference) {
  if (useSandbox(token)) return preference.sandbox_init_point || ""
  return preference.init_point || ""
}

routerAdd("POST", "/api/donaciones/checkout", (e) => {
  const body = e.requestInfo().body || {}
  const projectId = String(body.projectId || "")
  const name = String(body.name || "").trim()
  const email = String(body.email || "").trim().toLowerCase()
  const amount = Number(body.amount)
  let kits = 0
  if (amount === 160) kits = 2
  if (amount === 320) kits = 4
  if (amount === 480) kits = 6

  if (!/^[a-z0-9]{15}$/.test(projectId)) {
    throw new BadRequestError("Proyecto inválido")
  }
  if (name.length < 2 || name.length > 80) {
    throw new BadRequestError("Ingresa tu nombre")
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) {
    throw new BadRequestError("Ingresa un correo válido")
  }
  if (!kits) {
    throw new BadRequestError("Elige 2, 4 o 6 kits")
  }

  let project
  try {
    project = $app.findRecordById("NEXO_Proyectos", projectId)
  } catch (err) {
    throw new NotFoundError("Proyecto no disponible")
  }
  if (!project.get("published") || !project.get("donations")) {
    throw new NotFoundError("Proyecto no disponible")
  }

  const token = $os.getenv("MP_ACCESS_TOKEN")
  if (!token) {
    throw new BadRequestError("Los pagos no están configurados")
  }

  const site = trimSlash($os.getenv("PUBLIC_SITE_URL"))
  if (!/^https?:\/\//.test(site)) {
    throw new BadRequestError("Los pagos no están configurados")
  }

  const donations = $app.findCollectionByNameOrId("NEXO_Donaciones")
  const record = new Record(donations)
  record.set("project", project.id)
  record.set("amount", amount)
  record.set("donor_name", name)
  record.set("donor_email", email)
  record.set("status", "pending")
  $app.save(record)

  const back = site + "/proyectos/" + project.get("slug")
  const payload = {
    items: [{
      id: project.id,
      title: (kits + " kits: " + String(project.get("title") || "NEXO")).slice(0, 120),
      quantity: 1,
      currency_id: "MXN",
      unit_price: amount,
    }],
    payer: { name: name, email: email },
    external_reference: record.id,
    metadata: { project_id: project.id, donation_id: record.id },
    back_urls: { success: back, failure: back, pending: back },
  }

  if (site.indexOf("https://") === 0) {
    payload.auto_return = "approved"
  }

  const pocketbaseUrl = trimSlash($os.getenv("PB_PUBLIC_URL"))
  if (/^https?:\/\//.test(pocketbaseUrl)) {
    payload.notification_url = pocketbaseUrl + "/api/donaciones/webhook"
  }

  const res = $http.send({
    url: "https://api.mercadopago.com/checkout/preferences",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(payload),
    timeout: 30,
  })

  const preference = res.json || {}
  const url = checkoutUrl(token, preference)
  if (res.statusCode < 200 || res.statusCode >= 300 || !url) {
    console.error("[donaciones] No se pudo crear la preferencia", res.statusCode, toString(res.body))
    $app.delete(record)
    throw new BadRequestError("No se pudo iniciar el pago")
  }

  record.set("preference_id", String(preference.id || ""))
  $app.save(record)

  return e.json(200, { url: url })
})

function applyPayment(e) {
  const info = e.requestInfo()
  const body = info.body || {}
  const data = body.data || {}
  const query = info.query || {}
  const paymentId = String(data.id || query["data.id"] || "")
  const topic = String(body.type || query.type || query.topic || "payment")

  if (topic !== "payment" || !/^\d+$/.test(paymentId)) {
    return e.json(200, { ok: true })
  }

  const secret = $os.getenv("MP_WEBHOOK_SECRET")
  if (secret) {
    const signature = String(headerValue(info.headers, "x-signature"))
    const requestId = String(headerValue(info.headers, "x-request-id"))
    let ts = ""
    let v1 = ""
    signature.split(",").forEach((part) => {
      const pieces = part.split("=")
      const key = String(pieces[0] || "").trim()
      const value = String(pieces.slice(1).join("=") || "").trim()
      if (key === "ts") ts = value
      if (key === "v1") v1 = value
    })
    const manifest = "id:" + paymentId + ";request-id:" + requestId + ";ts:" + ts + ";"
    if (!v1 || !$security.equal($security.hs256(manifest, secret), v1)) {
      throw new BadRequestError("Firma inválida")
    }
  }

  const token = $os.getenv("MP_ACCESS_TOKEN")
  if (!token) {
    throw new BadRequestError("Los pagos no están configurados")
  }

  const res = $http.send({
    url: "https://api.mercadopago.com/v1/payments/" + paymentId,
    method: "GET",
    headers: { Authorization: "Bearer " + token },
    timeout: 30,
  })
  if (res.statusCode < 200 || res.statusCode >= 300) {
    console.error("[donaciones] No se pudo consultar el pago", res.statusCode, toString(res.body))
    throw new Error("No se pudo consultar el pago")
  }

  const payment = res.json || {}
  const donationId = String(payment.external_reference || "")
  if (!/^[a-z0-9]{15}$/.test(donationId)) {
    return e.json(200, { ok: true })
  }

  let record
  try {
    record = $app.findRecordById("NEXO_Donaciones", donationId)
  } catch (err) {
    console.error("[donaciones] Donación no encontrada", donationId)
    return e.json(200, { ok: true })
  }

  if (record.get("status") === "approved") {
    return e.json(200, { ok: true })
  }

  const paid = Number(payment.transaction_amount)
  const expected = Number(record.get("amount"))
  let status = String(payment.status || "unknown")
  if (status === "approved" && Math.abs(paid - expected) > 0.001) {
    status = "amount_mismatch"
    console.error("[donaciones] Monto distinto", donationId, paid, expected)
  }

  record.set("payment_id", paymentId)
  record.set("status", status.slice(0, 40))
  $app.save(record)

  return e.json(200, { ok: true })
}

routerAdd("POST", "/api/donaciones/webhook", (e) => applyPayment(e))
routerAdd("GET", "/api/donaciones/webhook", (e) => applyPayment(e))
