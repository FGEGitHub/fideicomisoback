const express = require('express')
const router = express.Router()
const { nivelesPermitidos } = require('../lib/auth')
const { gastosDevengados } = require('../controladores/gastosDevengadosControlador')

router.get('/:anio', nivelesPermitidos(3, 6), gastosDevengados)

module.exports = router
