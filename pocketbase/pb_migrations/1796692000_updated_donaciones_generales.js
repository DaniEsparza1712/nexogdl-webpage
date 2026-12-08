/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
  const donations = app.findCollectionByNameOrId("NEXO_Donaciones")
  const projectField = donations.fields.getByName("project")
  projectField.required = false
  projectField.minSelect = 0
  app.save(donations)

  const options = app.findCollectionByNameOrId("NEXO_Opcion_Donacion")
  options.listRule = ""
  options.viewRule = ""
  app.save(options)

  const projects = app.findCollectionByNameOrId("NEXO_Proyectos")
  projects.fields.getByName("donations").help = "El proyecto aparece en la página de donaciones"
  return app.save(projects)
}, (app) => {
  const donations = app.findCollectionByNameOrId("NEXO_Donaciones")
  const projectField = donations.fields.getByName("project")
  projectField.required = true
  projectField.minSelect = 1
  app.save(donations)

  const options = app.findCollectionByNameOrId("NEXO_Opcion_Donacion")
  options.listRule = null
  options.viewRule = null
  app.save(options)

  const projects = app.findCollectionByNameOrId("NEXO_Proyectos")
  projects.fields.getByName("donations").help = "Muestra el formulario de donación en la página del proyecto"
  return app.save(projects)
})
