#!/usr/bin/env node

/**
 * Скрипт для загрузки датасета UNSW-NB15 и импорта в БД
 * Датасет: https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/
 * 
 * Использование:
 * 1. Скачайте UNSW-NB15-CSV.zip
 * 2. Распакуйте в папку datasets/unsw-nb15/
 * 3. Запустите: node seed-unsw-dataset.mjs
 */

import mysql from 'mysql2/promise.js';
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  console.error('❌ Ошибка: DATABASE_URL не установлен в .env.local');
  process.exit(1);
}

// Парсим DATABASE_URL
const urlMatch = DATABASE_URL.match(/mysql:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/(.+)/);
if (!urlMatch) {
  console.error('❌ Ошибка: неверный формат DATABASE_URL');
  process.exit(1);
}

const [, user, password, host, port, database] = urlMatch;

const pool = mysql.createPool({
  host,
  port: parseInt(port),
  user,
  password,
  database,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Маппинг типов атак из UNSW-NB15
const ATTACK_TYPE_MAPPING = {
  'Normal': 'normal',
  'Generic': 'generic-attack',
  'Exploits': 'vulnerability-exploit',
  'Fuzzers': 'fuzzing-attack',
  'DoS': 'ddos',
  'Reconnaissance': 'port-scanning',
  'Analysis': 'analysis',
  'Backdoors': 'malware',
  'Shellcode': 'malware',
  'Worms': 'malware',
};

// Маппинг серьезности
const SEVERITY_MAPPING = {
  'normal': 'low',
  'generic-attack': 'medium',
  'vulnerability-exploit': 'high',
  'fuzzing-attack': 'medium',
  'ddos': 'critical',
  'port-scanning': 'low',
  'analysis': 'low',
  'malware': 'critical',
};

// Функция для чтения CSV файла построчно
async function readCSVFile(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    const fileStream = fs.createReadStream(filePath);
    
    const rl = readline.createInterface({
      input: fileStream,
      crlfDelay: Infinity,
    });
    
    let isFirstLine = true;
    let headers = [];
    
    rl.on('line', (line) => {
      if (isFirstLine) {
        headers = line.split(',').map(h => h.trim());
        isFirstLine = false;
      } else {
        const values = line.split(',').map(v => v.trim());
        const row = {};
        headers.forEach((header, index) => {
          row[header] = values[index];
        });
        rows.push(row);
      }
    });
    
    rl.on('close', () => {
      resolve(rows);
    });
    
    rl.on('error', reject);
  });
}

// Основная функция
async function seedUNSWDataset() {
  const connection = await pool.getConnection();
  
  try {
    console.log('🚀 Начинаю загрузку датасета UNSW-NB15...\n');
    
    // Проверяем наличие файлов датасета
    const datasetDir = './datasets/unsw-nb15';
    if (!fs.existsSync(datasetDir)) {
      console.log('📥 Датасет не найден. Инструкция по загрузке:');
      console.log('');
      console.log('1. Перейдите на: https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/');
      console.log('2. Скачайте файл: UNSW-NB15-CSV.zip');
      console.log('3. Распакуйте в папку: datasets/unsw-nb15/');
      console.log('4. Запустите этот скрипт снова');
      console.log('');
      return;
    }
    
    // Ищем CSV файлы
    const csvFiles = fs.readdirSync(datasetDir)
      .filter(f => f.endsWith('.csv'))
      .sort();
    
    if (csvFiles.length === 0) {
      console.log('❌ CSV файлы не найдены в папке datasets/unsw-nb15/');
      return;
    }
    
    console.log(`📁 Найдено ${csvFiles.length} CSV файлов:`);
    csvFiles.forEach(f => console.log(`  • ${f}`));
    console.log('');
    
    let totalInserted = 0;
    
    // Обрабатываем каждый CSV файл
    for (const csvFile of csvFiles) {
      const filePath = path.join(datasetDir, csvFile);
      console.log(`📖 Обрабатываю ${csvFile}...`);
      
      try {
        const rows = await readCSVFile(filePath);
        console.log(`  Прочитано ${rows.length} строк`);
        
        let inserted = 0;
        
        for (const row of rows) {
          try {
            // Извлекаем нужные поля
            const attackType = row.Label || row.attack_type || 'Normal';
            const incidentType = ATTACK_TYPE_MAPPING[attackType] || 'unknown';
            const severity = SEVERITY_MAPPING[incidentType] || 'medium';
            
            // Извлекаем IP адреса
            const sourceIp = row.srcip || row.src_ip || '0.0.0.0';
            const destIp = row.dstip || row.dst_ip || '0.0.0.0';
            
            // Создаем описание
            const description = `UNSW-NB15 Dataset: ${attackType} attack from ${sourceIp} to ${destIp}`;
            
            const query = `
              INSERT INTO incidents (
                type, severity, sourceIp, description, status, detectedAt
              ) VALUES (?, ?, ?, ?, ?, NOW())
            `;
            
            const values = [
              incidentType,
              severity,
              sourceIp,
              description,
              'open',
            ];
            
            await connection.execute(query, values);
            inserted++;
            
          } catch (error) {
            // Пропускаем ошибки отдельных строк
            continue;
          }
        }
        
        console.log(`  ✓ Загружено ${inserted} инцидентов из ${csvFile}`);
        totalInserted += inserted;
        
      } catch (error) {
        console.error(`  ❌ Ошибка при обработке ${csvFile}:`, error.message);
      }
    }
    
    console.log(`\n✅ Успешно загружено ${totalInserted} инцидентов из датасета!\n`);
    
    // Показываем статистику
    const stats = await connection.execute(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical,
        SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high,
        SUM(CASE WHEN severity = 'medium' THEN 1 ELSE 0 END) as medium,
        SUM(CASE WHEN severity = 'low' THEN 1 ELSE 0 END) as low
      FROM incidents
    `);
    
    const [row] = stats[0];
    console.log('📊 Общая статистика в БД:');
    console.log(`  • Всего инцидентов: ${row.total}`);
    console.log(`  • Critical: ${row.critical}`);
    console.log(`  • High: ${row.high}`);
    console.log(`  • Medium: ${row.medium}`);
    console.log(`  • Low: ${row.low}\n`);
    
  } catch (error) {
    console.error('❌ Ошибка:', error);
    process.exit(1);
  } finally {
    await connection.release();
    await pool.end();
  }
}

// Запускаем
seedUNSWDataset().catch(error => {
  console.error('❌ Критическая ошибка:', error);
  process.exit(1);
});
