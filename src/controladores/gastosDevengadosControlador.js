const pool = require('../database')

// GASTOS DEVENGADOS (nivel 6): el cuadro del Excel de control, fila por fila
// (se carga con database/gastos_devengados.sql).
//   GET /gastosdevengados/:anio     solo niveles 3 y 6
const gastosDevengados = async (req, res) => {
    const anio = parseInt(req.params.anio, 10)
    if (!anio || anio < 2000 || anio > 2100) return res.status(400).json({ error: 'Año inválido' })
    try {
        const filasDb = await pool.query('SELECT * FROM gastos_devengados WHERE anio = ? ORDER BY orden', [anio])
        const num = (v) => (v === null ? null : parseFloat(v))
        const filas = filasDb.map((f) => ({
            concepto: f.concepto,
            tipo: f.tipo,
            meses: Array.from({ length: 12 }, (_, i) => num(f['m' + (i + 1)])),
            total: num(f.total),
            mesesTexto: f.meses_texto ? f.meses_texto.split(',').map(Number) : [],
        }))
        res.json({ anio, filas })
    } catch (err) {
        // Tabla todavía no creada: la pantalla avisa que no hay datos.
        if (err && err.code === 'ER_NO_SUCH_TABLE') return res.json({ anio, filas: [] })
        console.error('Error en gastosDevengados:', err)
        res.status(500).json({ error: 'Error al obtener los gastos devengados' })
    }
}

module.exports = { gastosDevengados }
