#!/usr/bin/env node

/**
 * Optimized UNSW-NB15 Data Loader with Streaming
 * Processes CSV files in chunks to avoid memory issues
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createReadStream } from 'fs';
import { createInterface } from 'readline';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const CSV_DIR = '/mnt/desktop/ai_incident_management_v3/CSV Files';
const CSV_FILES = [
  'UNSW-NB15_1.csv',
  'UNSW-NB15_2.csv',
  'UNSW-NB15_3.csv',
  'UNSW-NB15_4.csv',
];

const ATTACK_MAPPING = {
  'Fuzzers': 'fuzzing',
  'Analysis': 'reconnaissance',
  'Backdoors': 'malware',
  'DoS': 'dos',
  'Exploits': 'exploitation',
  'Generic': 'generic_attack',
  'Reconnaissance': 'reconnaissance',
  'Shellcode': 'shellcode',
  'Worms': 'malware',
  'Normal': 'normal'
};

const SEVERITY_MAPPING = {
  'fuzzing': 'medium',
  'reconnaissance': 'low',
  'malware': 'critical',
  'dos': 'critical',
  'exploitation': 'high',
  'generic_attack': 'medium',
  'shellcode': 'critical',
  'normal': 'low'
};

let connection;
let totalProcessed = 0;
let totalInserted = 0;
let totalFailed = 0;

async function connectDB() {
  console.log('🔗 Connecting to database...');
  
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error('DATABASE_URL not set');
  }
  
  try {
    connection = await mysql.createConnection(dbUrl);
    console.log('✅ Connected to database');
  } catch (error) {
    console.error('❌ Database connection failed:', error.message);
    throw error;
  }
}

async function parseCSVLine(line, headers) {
  // Simple CSV parsing (handles basic cases)
  const values = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];
    
    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  values.push(current.trim());
  
  const record = {};
  headers.forEach((header, index) => {
    record[header] = values[index] || '';
  });
  
  return record;
}

async function processCSVFile(filePath) {
  console.log(`\n📥 Processing ${path.basename(filePath)}...`);
  
  return new Promise((resolve, reject) => {
    const fileStream = createReadStream(filePath, { encoding: 'utf-8' });
    const rl = createInterface({
      input: fileStream,
      crlfDelay: Infinity
    });
    
    let headers = [];
    let lineCount = 0;
    let batchSize = 0;
    let batch = [];
    
    rl.on('line', async (line) => {
      try {
        if (lineCount === 0) {
          // Parse headers
          headers = line.split(',').map(h => h.trim());
          console.log(`   Headers: ${headers.length} columns`);
          lineCount++;
          return;
        }
        
        // Parse record
        const record = await parseCSVLine(line, headers);
        
        // Skip if missing critical fields
        if (!record['srcip'] || !record['dstip']) {
          return;
        }
        
        // Add to batch
        batch.push(record);
        batchSize++;
        totalProcessed++;
        
        // Insert batch when it reaches 500 records
        if (batchSize >= 500) {
          rl.pause();
          await insertBatch(batch);
          batch = [];
          batchSize = 0;
          rl.resume();
        }
        
        if (totalProcessed % 10000 === 0) {
          process.stdout.write(`\r   Processed: ${totalProcessed} | Inserted: ${totalInserted}`);
        }
        
        lineCount++;
      } catch (error) {
        console.error(`   Error parsing line ${lineCount}:`, error.message);
      }
    });
    
    rl.on('close', async () => {
      // Insert remaining batch
      if (batch.length > 0) {
        await insertBatch(batch);
      }
      console.log(`\n   ✓ File completed: ${lineCount} lines processed`);
      resolve();
    });
    
    rl.on('error', reject);
  });
}

async function insertBatch(records) {
  for (const record of records) {
    try {
      const attackCat = record['attack_cat'] || 'Normal';
      const incidentType = ATTACK_MAPPING[attackCat] || 'generic_attack';
      const severity = SEVERITY_MAPPING[incidentType] || 'medium';
      const label = record['Label'] || '0';
      
      // Skip normal traffic (keep only 10% for balance)
      if (label === '0' && Math.random() > 0.1) {
        continue;
      }
      
      const query = `
        INSERT INTO incidents (
          type, severity, status, sourceIp, description, 
          additionalData, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
      `;
      
      const description = `UNSW-NB15: ${incidentType} from ${record['srcip']} to ${record['dstip']}`;
      
      const additionalData = JSON.stringify({
        srcport: record['sport'],
        dstport: record['dsport'],
        protocol: record['proto'],
        state: record['state'],
        duration: record['dur'],
        sbytes: record['sbytes'],
        dbytes: record['dbytes'],
        service: record['service'],
        attack_cat: attackCat,
        label: label,
        dataset: 'UNSW-NB15'
      });
      
      await connection.execute(query, [
        incidentType,
        severity,
        'open',
        record['srcip'],
        description,
        additionalData
      ]);
      
      totalInserted++;
    } catch (error) {
      totalFailed++;
      if (totalFailed <= 5) {
        console.error(`   ❌ Insert error:`, error.message);
      }
    }
  }
}

async function main() {
  console.log('='.repeat(60));
  console.log('UNSW-NB15 Streaming Data Loader');
  console.log('='.repeat(60));
  
  try {
    // Connect to database
    await connectDB();
    
    // Process each CSV file
    for (const csvFile of CSV_FILES) {
      const filePath = path.join(CSV_DIR, csvFile);
      if (fs.existsSync(filePath)) {
        await processCSVFile(filePath);
      } else {
        console.warn(`⚠️  File not found: ${filePath}`);
      }
    }
    
    console.log('\n' + '='.repeat(60));
    console.log(`✅ Completed!`);
    console.log(`   Total processed: ${totalProcessed}`);
    console.log(`   Total inserted: ${totalInserted}`);
    console.log(`   Total failed: ${totalFailed}`);
    console.log('='.repeat(60));
    console.log('\nNext steps:');
    console.log('1. Start the app: pnpm dev');
    console.log('2. Open: http://localhost:3000');
    console.log('3. View incidents in the dashboard');
    console.log('='.repeat(60));
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
    }
  }
}

main();
