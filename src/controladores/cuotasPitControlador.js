const pool = require('../database')

// =========================================================================
// CUOTAS PIT (nivel 6) — cuadro de cuotas del Parque Industrial por cliente y mes,
// cargado desde el Excel de control (database/cuotas_pit.sql).
//
//   GET /cuotaspit/:anio     solo niveles 3 y 6
//
// Devuelve los clientes con sus cuotas mes a mes (monto, estado y fecha de pago),
// el índice de actualización de cada mes y el último pago registrado.
// Si todavía no se cargaron las tablas devuelve { sinDatos: true } (no es un error).
// =========================================================================

const cuotasPit = async (req, res) => {
    try {
        const anio = parseInt(req.params.anio, 10)
        if (!anio || anio < 2000 || anio > 2100) return res.status(400).json({ error: 'Año inválido' })

        const clientesDb = await pool.query(
            `SELECT cliente, estado, cuotas_total, cuotas_liquidadas, cuotas_pagadas, cuotas_impagas, nota
             FROM cuotas_pit_clientes WHERE anio = ? ORDER BY orden`,
            [anio]
        )
        const cuotasDb = await pool.query(
            `SELECT cliente, mes, monto, estado, DATE_FORMAT(fecha_pago, '%Y-%m-%d') AS fecha_pago
             FROM cuotas_pit_cuotas WHERE anio = ?`,
            [anio]
        )
        const indicesDb = await pool.query(
            'SELECT mes, indice FROM cuotas_pit_indices WHERE anio = ? ORDER BY mes',
            [anio]
        )

        const porCliente = {}
        const clientes = clientesDb.map((c) => {
            const fila = {
                cliente: c.cliente,
                estado: c.estado,
                cuotasTotal: c.cuotas_total,
                cuotasLiquidadas: c.cuotas_liquidadas,
                cuotasPagadas: c.cuotas_pagadas,
                cuotasImpagas: c.cuotas_impagas,
                nota: c.nota,
                meses: {},
            }
            porCliente[c.cliente] = fila
            return fila
        })

        let ultimoPago = null
        for (const q of cuotasDb) {
            const fila = porCliente[q.cliente]
            if (!fila) continue
            fila.meses[q.mes] = { monto: parseFloat(q.monto) || 0, estado: q.estado, fechaPago: q.fecha_pago }
            if (q.fecha_pago && (!ultimoPago || q.fecha_pago > ultimoPago)) ultimoPago = q.fecha_pago
        }

        const indices = {}
        for (const i of indicesDb) indices[i.mes] = parseFloat(i.indice)

        // Flujo de cobranzas REAL de cada mes (lo que de verdad se cobró, cargado a mano en el Excel de control).
        const realDb = await pool.query('SELECT mes, monto FROM cuotas_pit_real WHERE anio = ? ORDER BY mes', [anio])
        const cobranzaReal = {}
        for (const q of realDb) cobranzaReal[q.mes] = parseFloat(q.monto) || 0

        res.json({ anio, sinDatos: clientes.length === 0, clientes, indices, cobranzaReal, ultimoPago })
    } catch (err) {
        // Tablas todavía no creadas: se avisa a la pantalla en vez de romper.
        if (err && err.code === 'ER_NO_SUCH_TABLE') return res.json({ anio: parseInt(req.params.anio, 10), sinDatos: true, clientes: [], indices: {}, cobranzaReal: {}, ultimoPago: null })
        console.error('Error en cuotasPit:', err)
        res.status(500).json({ error: 'Error al obtener las cuotas del PIT' })
    }
}

module.exports = { cuotasPit }
