import * as fs from 'node:fs'
import * as path from 'node:path'
import * as dotenv from 'dotenv'
import { parseDesiKitchenSalesWorkbook } from '../lib/desi-kitchen/parse-sales-report'
import { importDesiKitchenSalesReport } from '../lib/desi-kitchen/sales-stats'

dotenv.config()

async function main() {
  const args = process.argv.slice(2)
  const dateFlag = args.indexOf('--date')
  const saleDate = dateFlag >= 0 ? args[dateFlag + 1] : undefined
  const files = args.filter((arg, index) => arg !== '--date' && index !== dateFlag + 1)
  if (files.length === 0) {
    throw new Error('Pass one or more Excel report paths')
  }

  for (const file of files) {
    const abs = path.resolve(file)
    const buffer = fs.readFileSync(abs)
    const report = parseDesiKitchenSalesWorkbook(buffer)
    const result = await importDesiKitchenSalesReport({
      fileName: path.basename(abs),
      report,
      saleDate,
    })
    console.log(result)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
