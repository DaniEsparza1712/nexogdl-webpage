/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const donations = app.findCollectionByNameOrId("NEXO_Donaciones")
  donations.fields.getByName("amount").min = 1
  return app.save(donations)
}, (app) => {
  const donations = app.findCollectionByNameOrId("NEXO_Donaciones")
  donations.fields.getByName("amount").min = 10
  return app.save(donations)
})
