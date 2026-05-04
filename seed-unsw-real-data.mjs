#!/usr/bin/env node

/**
 * Load UNSW-NB15 incidents into database
 * This script reads the CSV files and creates incidents in the database
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';
import { parse } from 'csv-parse/sync';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Configuration
const CSV_DIR = 'C:/Users/daniko/PycharmProjects/ai_incident_management_v3/CSV Files';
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

// Database connection
let connection;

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

async function loadCSVFile(filePath) {
  console.log(`📥 Loading ${path.basename(filePath)}...`);
  
  if (!fs.existsSync(filePath)) {
    console.warn(`⚠️  File not found: ${filePath}`);
    return [];
  }
  
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const records = parse(content, {
      columns: true,
      skip_empty_lines: true,
      relax_column_count: true,
    });
    
    console.log(`   ✓ Loaded ${records.length} records`);
    return records;
  } catch (error) {
    console.error(`❌ Error reading ${filePath}:`, error.message);
    return [];
  }
}

async function insertIncidents(records, batchSize = 100) {
  console.log(`\n📊 Inserting ${records.length} incidents into database...`);
  
  let inserted = 0;
  let failed = 0;
  
  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    
    for (const record of batch) {
      try {
        const attackCat = record['attack_cat'] || 'Normal';
        const incidentType = ATTACK_MAPPING[attackCat] || 'generic_attack';
        const severity = SEVERITY_MAPPING[incidentType] || 'medium';
        const label = record['Label'] || 0;
        
        // Skip normal traffic (optional - set to false to include normal traffic)
        if (label === '0' && Math.random() > 0.1) {
          continue;
        }
        
        const query = `
          INSERT INTO incidents (
            type, severity, status, sourceIp, description, 
            additionalData, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW())
        `;
        
        const description = `
UNSW-NB15 Incident: ${incidentType}
Source IP: ${record['srcip'] || 'N/A'}
Destination IP: ${record['dstip'] || 'N/A'}
Protocol: ${record['proto'] || 'N/A'}
Duration: ${record['dur'] || 'N/A'}s
Bytes Sent: ${record['sbytes'] || 0}
Bytes Received: ${record['dbytes'] || 0}
Attack Category: ${attackCat}
        `.trim();
        
        const additionalData = JSON.stringify({
          srcport: record['sport'],
          dstport: record['dsport'],
          protocol: record['proto'],
          state: record['state'],
          duration: record['dur'],
          sbytes: record['sbytes'],
          dbytes: record['dbytes'],
          service: record['service'],
          sload: record['Sload'],
          dload: record['Dload'],
          spkts: record['Spkts'],
          dpkts: record['Dpkts'],
          attack_cat: attackCat,
          label: label,
          dataset: 'UNSW-NB15'
        });
        
        await connection.execute(query, [
          incidentType,
          severity,
          'open',
          record['srcip'] || '0.0.0.0',
          description,
          additionalData
        ]);
        
        inserted++;
        
        if (inserted % 1000 === 0) {
          console.log(`   ✓ Inserted ${inserted} incidents...`);
        }
      } catch (error) {
        failed++;
        if (failed <= 5) {
          console.error(`   ❌ Error inserting incident:`, error.message);
        }
      }
    }
    
    // Show progress
    const progress = Math.min(i + batchSize, records.length);
    const percent = Math.round((progress / records.length) * 100);
    process.stdout.write(`\r   Progress: ${progress}/${records.length} (${percent}%)`);
  }
  
  console.log(`\n✅ Inserted ${inserted} incidents (${failed} failed)`);
  return inserted;
}

async function main() {
  console.log('='.repeat(60));
  console.log('UNSW-NB15 Real Data Loader');
  console.log('='.repeat(60));
  
  try {
    // Connect to database
    await connectDB();
    
    // Load all CSV files
    let allRecords = [];
    for (const csvFile of CSV_FILES) {
      const filePath = path.join(CSV_DIR, csvFile);
      const records = await loadCSVFile(filePath);
      allRecords = allRecords.concat(records);
    }
    
    if (allRecords.length === 0) {
      console.error('❌ No records loaded from CSV files');
      process.exit(1);
    }
    
    console.log(`\n📊 Total records loaded: ${allRecords.length}`);
    
    // Sample records for faster loading (optional)
    // Uncomment to load only 10% of data for testing
    // const sampleSize = Math.ceil(allRecords.length * 0.1);
    // allRecords = allRecords.slice(0, sampleSize);
    // console.log(`📊 Sampling ${sampleSize} records for testing`);
    
    // Insert incidents
    const inserted = await insertIncidents(allRecords);
    
    console.log('\n' + '='.repeat(60));
    console.log(`✅ Successfully loaded ${inserted} incidents from UNSW-NB15!`);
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
