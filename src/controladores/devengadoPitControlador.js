const pool = require('../database')

// =========================================================================
// DEVENGADO MENSUAL DEL PIT (nivel6) — cuotas devengadas mes por mes, con el
// detalle por cliente.
//
// Misma definición que el "Flujo de fondos PIT" (flujoPit en cuotasControlador):
//   - cuotas de la zona PIT, vigentes (cuota_cancelada = 'No');
//   - el monto de cada cuota es cuota_con_ajuste (ya ajustado por ICC) y, si
//     todavía no se calculó, la amortización base (cuotas con parcialidad
//     distinta de 'Final' = ICC pendiente, se informan aparte);
//   - cada cuota se devenga en SU mes de vencimiento; los meses futuros todavía
//     no se devengan (aunque ya tengan el ICC cargado).
//
// Se informan dos totales por mes:
//   - todos los clientes del PIT (igual que el flujo de fondos), y
//   - solo los clientes habilitados (igual que el reporte de Deudores).
//
//   GET /devengadopit/:anio     solo niveles 3 y 6
// =========================================================================

const soloDigitos = (v) => String(v ?? '').replace(/\D/g, '')
const numero = (v) => parseFloat(v) || 0
const redondear = (n) => Math.round(n * 100) / 100

const devengadoPit = async (req, res) => {
    try {
        const anio = parseInt(req.params.anio, 10)
        if (!anio || anio < 2000 || anio > 2100) return res.status(400).json({ error: 'Año inválido' })

        const hoy = new Date()
        const mesActualIdx = hoy.getFullYear() * 12 + (hoy.getMonth() + 1)

        // Una fila por (mes, cliente): suma del monto nominal de sus cuotas de ese mes.
        const filas = await pool.query(
            `SELECT mes, cuil_cuit,
                    COUNT(*) AS cuotas,
                    SUM(parcialidad <> 'Final') AS icc_pendiente,
                    SUM(IF(cuota_con_ajuste > 0, cuota_con_ajuste, Amortizacion)) AS devengado
             FROM cuotas
             WHERE zona = 'PIT' AND cuota_cancelada = 'No' AND anio = ?
               AND (anio * 12 + mes) <= ?
             GROUP BY mes, cuil_cuit`,
            [anio, mesActualIdx]
        )

        const clientesDb = await pool.query(
            `SELECT cuil_cuit, Nombre, razon, habilitado FROM clientes WHERE zona = 'PIT'`
        )
        const datosCliente = {}
        for (const c of clientesDb) {
            const k = soloDigitos(c.cuil_cuit)
            if (k && !datosCliente[k]) datosCliente[k] = c
        }

        const meses = {}
        for (let mes = 1; mes <= 12; mes++) {
            meses[mes] = { mes, cuotas: 0, iccPendiente: 0, devengado: 0, cuotasHabilitados: 0, devengadoHabilitados: 0 }
        }
        const porCliente = {}

        for (const f of filas) {
            const k = soloDigitos(f.cuil_cuit)
            const datos = datosCliente[k]
            const habilitado = !!datos && datos.habilitado === 'Si'
            const monto = numero(f.devengado)
            const m = meses[f.mes]
            if (!m) continue

            m.cuotas += f.cuotas
            m.iccPendiente += numero(f.icc_pendiente)
            m.devengado += monto
            if (habilitado) {
                m.cuotasHabilitados += f.cuotas
                m.devengadoHabilitados += monto
            }

            const cli = (porCliente[k] ||= {
                cuil_cuit: (datos && datos.cuil_cuit) || f.cuil_cuit,
                nombre: (datos && (datos.Nombre || datos.razon)) || '',
                habilitado,
                meses: {},
            })
            cli.meses[f.mes] = redondear((cli.meses[f.mes] || 0) + monto)
        }

        const resultadoMeses = Object.values(meses).map((m) => ({
            ...m,
            devengado: redondear(m.devengado),
            devengadoHabilitados: redondear(m.devengadoHabilitados),
        }))

        const clientes = Object.values(porCliente).sort((a, b) =>
            String(a.nombre || a.cuil_cuit).localeCompare(String(b.nombre || b.cuil_cuit), 'es', { sensitivity: 'base' })
        )

        // Son datos que se actualizan con cada carga de ICC o de pagos: no deben quedar en cache.
        res.set('Cache-Control', 'no-store')
        res.json({
            anio,
            mesActual: { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 },
            meses: resultadoMeses,
            clientes,
        })
    } catch (error) {
        console.error('Error en devengadoPit:', error)
        res.status(500).json({ error: 'Error al calcular el devengado del PIT' })
    }
}

module.exports = { devengadoPit }
