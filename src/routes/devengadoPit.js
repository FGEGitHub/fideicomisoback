const express = require('express')
const router = express.Router()
const { nivelesPermitidos } = require('../lib/auth')
const { devengadoPit } = require('../controladores/devengadoPitControlador')

// Nivel 6 (flujo de fondos) y nivel 3 (gerencia). Coincidencia exacta de nivel.
router.get('/:anio', nivelesPermitidos(3, 6), devengadoPit)

module.exports = router
