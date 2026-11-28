/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_640422059")

  collection.fields.addAt(collection.fields.length, new Field({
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

  const hospital = app.findRecordsByFilter(
    "NEXO_Proyectos",
    "slug = {:slug}",
    "",
    1,
    0,
    { slug: "visita-hospital-civil" }
  )

  for (const record of hospital) {
    record.set("donations", true)
    app.save(record)
  }
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_640422059")

  collection.fields.removeById("bool2847193651")

  return app.save(collection)
})
