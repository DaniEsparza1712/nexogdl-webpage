/// <reference path="../pb_data/types.d.ts" />

routerAdd("POST", "/api/donaciones/checkout", (e) => {
  const trimSlash = (value) => String(value || "").replace(/\/+$/, "")
  const wholePesos = (value) => typeof value === "number" && isFinite(value) && Math.floor(value) === value
  const body = e.requestInfo().body || {}
  const projectId = String(body.projectId || "")
  const optionId = String(body.optionId || "")
  const custom = body.custom === true
  const name = String(body.name || "").trim()
  const email = String(body.email || "").trim().toLowerCase()
  const amount = Number(body.amount)

  if (projectId && !/^[a-z0-9]{15}$/.test(projectId)) {
    throw new BadRequestError("Proyecto inválido")
  }
  if (optionId && !/^[a-z0-9]{15}$/.test(optionId)) {
    throw new BadRequestError("Opción de donación inválida")
  }
  if (name.length < 2 || name.length > 80) {
    throw new BadRequestError("Ingresa tu nombre")
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) {
    throw new BadRequestError("Ingresa un correo válido")
  }
  if (!wholePesos(amount) || amount < 1 || amount > 3000) {
    throw new BadRequestError("Ingresa una cantidad entre $1 y $3,000")
  }

  let project = null
  let itemTitle = "Donación general NEXO"
  if (projectId) {
    try {
      project = $app.findRecordById("NEXO_Proyectos", projectId)
    } catch (err) {
      throw new NotFoundError("Proyecto no disponible")
    }
    if (!project.get("published") || !project.get("donations")) {
      throw new NotFoundError("Proyecto no disponible")
    }

    const projectTitle = String(project.get("title") || "NEXO")
    if (optionId) {
      let option
      try {
        option = $app.findRecordById("NEXO_Opcion_Donacion", optionId)
      } catch (err) {
        throw new BadRequestError("Opción de donación inválida")
      }
      const linked = project.get("donation_options") || []
      const ids = Array.isArray(linked) ? linked : (linked ? [linked] : [])
      let belongs = false
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i]) === option.id) belongs = true
      }
      if (!belongs || Number(option.get("quantity")) !== amount) {
        throw new BadRequestError("Opción de donación inválida")
      }
      itemTitle = String(option.get("concept") || "Donación") + ": " + projectTitle
    } else if (custom) {
      itemTitle = "Donación: " + projectTitle
    } else {
      throw new BadRequestError("Elige una opción de donación")
    }
  } else if (!custom) {
    throw new BadRequestError("Ingresa una cantidad")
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
  if (project) record.set("project", project.id)
  record.set("amount", amount)
  record.set("donor_name", name)
  record.set("donor_email", email)
  record.set("status", "pending")
  $app.save(record)

  const slug = project ? String(project.get("slug") || "") : ""
  let back = site + "/donaciones"
  if (slug && slug.indexOf(" ") < 0 && slug.indexOf("?") < 0 && slug.indexOf("#") < 0 && slug.indexOf("&") < 0) {
    back += "?proyecto=" + encodeURIComponent(slug)
  }
  const payload = {
    items: [{
      id: project ? project.id : "general",
      title: itemTitle.slice(0, 120),
      quantity: 1,
      currency_id: "MXN",
      unit_price: amount,
    }],
    payer: { name: name, email: email },
    external_reference: record.id,
    metadata: { project_id: project ? project.id : "", donation_id: record.id },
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
  const sandbox = String(token).indexOf("TEST-") === 0 || String($os.getenv("MP_SANDBOX") || "").toLowerCase() === "true"
  const url = sandbox ? (preference.sandbox_init_point || "") : (preference.init_point || "")
  if (res.statusCode < 200 || res.statusCode >= 300 || !url) {
    console.error("[donaciones] No se pudo crear la preferencia", res.statusCode, toString(res.body))
    $app.delete(record)
    throw new BadRequestError("No se pudo iniciar el pago")
  }

  record.set("preference_id", String(preference.id || ""))
  $app.save(record)

  return e.json(200, { url: url })
})

routerAdd("POST", "/api/donaciones/webhook", (e) => {
  const info = e.requestInfo()
  const headers = info.headers || {}
  const headerValue = (name) => {
    const key = String(name || "").toLowerCase().replace(/-/g, "_")
    return headers[key] || headers[name] || ""
  }
  const body = info.body || {}
  const data = body.data || {}
  const query = info.query || {}
  const paymentId = String(data.id || query["data.id"] || "")
  const topic = String(body.type || query.type || query.topic || "payment")

  if (topic !== "payment" || !/^\d+$/.test(paymentId)) {
    return e.json(200, { ok: true })
  }

  const secret = String($os.getenv("MP_WEBHOOK_SECRET") || "").trim()
  if (secret) {
    const signature = String(headerValue("x-signature"))
    const requestId = String(headerValue("x-request-id"))
    let ts = ""
    let v1 = ""
    signature.split(",").forEach((part) => {
      const pieces = part.split("=")
      const key = String(pieces[0] || "").trim()
      const value = String(pieces.slice(1).join("=") || "").trim()
      if (key === "ts") ts = value
      if (key === "v1") v1 = value
    })
    const signedId = String(query["data.id"] || query.data_id || data.id || paymentId).toLowerCase()
    const manifest = "id:" + signedId + ";request-id:" + requestId + ";ts:" + ts + ";"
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
})

routerAdd("GET", "/api/donaciones/webhook", (e) => {
  const info = e.requestInfo()
  const headers = info.headers || {}
  const headerValue = (name) => {
    const key = String(name || "").toLowerCase().replace(/-/g, "_")
    return headers[key] || headers[name] || ""
  }
  const body = info.body || {}
  const data = body.data || {}
  const query = info.query || {}
  const paymentId = String(data.id || query["data.id"] || "")
  const topic = String(body.type || query.type || query.topic || "payment")

  if (topic !== "payment" || !/^\d+$/.test(paymentId)) {
    return e.json(200, { ok: true })
  }

  const secret = String($os.getenv("MP_WEBHOOK_SECRET") || "").trim()
  if (secret) {
    const signature = String(headerValue("x-signature"))
    const requestId = String(headerValue("x-request-id"))
    let ts = ""
    let v1 = ""
    signature.split(",").forEach((part) => {
      const pieces = part.split("=")
      const key = String(pieces[0] || "").trim()
      const value = String(pieces.slice(1).join("=") || "").trim()
      if (key === "ts") ts = value
      if (key === "v1") v1 = value
    })
    const signedId = String(query["data.id"] || query.data_id || data.id || paymentId).toLowerCase()
    const manifest = "id:" + signedId + ";request-id:" + requestId + ";ts:" + ts + ";"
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
})
