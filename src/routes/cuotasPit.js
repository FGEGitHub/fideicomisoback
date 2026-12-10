const express = require('express')
const router = express.Router()
const { nivelesPermitidos } = require('../lib/auth')
const { cuotasPit } = require('../controladores/cuotasPitControlador')

// Nivel 6 (flujo de fondos) y nivel 3 (gerencia). Coincidencia exacta de nivel.
router.get('/:anio', nivelesPermitidos(3, 6), cuotasPit)

module.exports = router
