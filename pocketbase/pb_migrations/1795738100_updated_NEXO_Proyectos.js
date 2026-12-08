/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("NEXO_Proyectos")

  let hasDonations = false
  try {
    hasDonations = !!collection.fields.getByName("donations")
  } catch (err) {
    hasDonations = false
  }

  if (!hasDonations) {
    collection.fields.add(new Field({
      "help": "Muestra el formulario de donación en la página del proyecto",
      "hidden": false,
      "id": "bool2847193651",
      "name": "donations",
      "presentable": false,
      "required": false,
      "system": false,
      "type": "bool"
    }))
    app.save(collection)
  }

  const hospital = app.findRecordsByFilter(
    "NEXO_Proyectos",
    'slug = "visita-hospital-civil"',
    "",
    1,
    0
  )

  for (const record of hospital) {
    if (!record.get("donations")) {
      record.set("donations", true)
      app.save(record)
    }
  }
}, (app) => {
  const collection = app.findCollectionByNameOrId("NEXO_Proyectos")

  collection.fields.removeByName("donations")

  return app.save(collection)
})
