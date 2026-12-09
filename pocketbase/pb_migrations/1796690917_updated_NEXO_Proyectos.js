/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const collection = app.findCollectionByNameOrId("pbc_640422059")

  try {
    if (collection.fields.getByName("donation_options")) return
  } catch (err) {
    // The relation is added below.
  }

  // add field
  collection.fields.addAt(15, new Field({
    "cascadeDelete": false,
    "collectionId": "pbc_2956645874",
    "help": "",
    "hidden": false,
    "id": "relation4204332599",
    "maxSelect": 10,
    "minSelect": 0,
    "name": "donation_options",
    "presentable": false,
    "required": false,
    "system": false,
    "type": "relation"
  }))

  return app.save(collection)
}, (app) => {
  const collection = app.findCollectionByNameOrId("pbc_640422059")

  // remove field
  collection.fields.removeById("relation4204332599")

  return app.save(collection)
})
