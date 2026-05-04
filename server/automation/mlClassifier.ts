/**
 * ML Classifier Module
 * Использует обученную Python модель для классификации инцидентов
 * 
 * Модель обучена на датасете инцидентов безопасности
 * Классифицирует текст описания инцидента на один из 10 типов
 */

import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export type IncidentType =
  | 'brute-force'
  | 'sql-injection'
  | 'phishing'
  | 'malware'
  | 'ddos'
  | 'privilege-escalation'
  | 'data-exfiltration'
  | 'unauthorized-access'
  | 'port-scanning'
  | 'vulnerability-exploit'
  | 'unknown';

export interface ClassificationResult {
  type: IncidentType;
  confidence: number;
  alternatives: Array<{ type: string; confidence: number }>;
}

/**
 * Классифицирует текст описания инцидента с помощью ML-модели
 * Использует Python скрипт для вызова обученной модели
 */
export async function classifyIncidentWithML(
  description: string
): Promise<ClassificationResult> {
  return new Promise((resolve, reject) => {
    // Путь к Python скрипту
    const scriptPath = path.join(__dirname, '../../ml_models/predict.py');

    // Запускаем Python процесс
    const python = spawn('python3', [scriptPath, description]);

    let output = '';
    let errorOutput = '';

    python.stdout.on('data', (data) => {
      output += data.toString();
    });

    python.stderr.on('data', (data) => {
      errorOutput += data.toString();
    });

    python.on('close', (code) => {
      if (code !== 0) {
        console.error('ML Model Error:', errorOutput);
        // Fallback на простую классификацию если модель недоступна
        resolve(fallbackClassification(description));
        return;
      }

      try {
        const result = JSON.parse(output);
        resolve(result);
      } catch (error) {
        console.error('Failed to parse ML output:', output);
        resolve(fallbackClassification(description));
      }
    });

    python.on('error', (error) => {
      console.error('Failed to spawn Python process:', error);
      // Fallback на простую классификацию
      resolve(fallbackClassification(description));
    });

    // Отправляем описание на stdin
    python.stdin.write(description);
    python.stdin.end();
  });
}

/**
 * Fallback классификация на основе паттернов
 * Используется если ML-модель недоступна
 */
function fallbackClassification(description: string): ClassificationResult {
  const text = description.toLowerCase();

  const patterns: Record<IncidentType, RegExp[]> = {
    'brute-force': [
      /failed login/i,
      /authentication fail/i,
      /brute force/i,
      /credential/i,
      /password attempt/i,
    ],
    'sql-injection': [
      /sql injection/i,
      /sql query/i,
      /database query/i,
      /union select/i,
      /where 1=1/i,
    ],
    'phishing': [
      /phishing/i,
      /malicious link/i,
      /fake login/i,
      /social engineering/i,
      /credential harvest/i,
    ],
    'malware': [
      /malware/i,
      /virus/i,
      /trojan/i,
      /ransomware/i,
      /rootkit/i,
      /worm/i,
    ],
    'ddos': [
      /ddos/i,
      /denial of service/i,
      /traffic spike/i,
      /botnet/i,
      /volumetric attack/i,
    ],
    'privilege-escalation': [
      /privilege escalation/i,
      /sudo abuse/i,
      /admin access/i,
      /unauthorized elevation/i,
    ],
    'data-exfiltration': [
      /data exfiltration/i,
      /data transfer/i,
      /file upload/i,
      /bulk download/i,
      /usb drive/i,
    ],
    'unauthorized-access': [
      /unauthorized access/i,
      /suspicious account/i,
      /unusual location/i,
      /permission violation/i,
    ],
    'port-scanning': [
      /port scan/i,
      /reconnaissance/i,
      /nmap/i,
      /network enumeration/i,
      /service discovery/i,
    ],
    'vulnerability-exploit': [
      /vulnerability/i,
      /exploit/i,
      /cve/i,
      /buffer overflow/i,
      /zero-day/i,
    ],
    'unknown': [],
  };

  // Ищем совпадения
  const scores: Record<IncidentType, number> = {
    'brute-force': 0,
    'sql-injection': 0,
    'phishing': 0,
    'malware': 0,
    'ddos': 0,
    'privilege-escalation': 0,
    'data-exfiltration': 0,
    'unauthorized-access': 0,
    'port-scanning': 0,
    'vulnerability-exploit': 0,
    'unknown': 0,
  };

  for (const [type, regexes] of Object.entries(patterns)) {
    for (const regex of regexes) {
      if (regex.test(text)) {
        scores[type as IncidentType]++;
      }
    }
  }

  // Находим тип с наибольшим количеством совпадений
  const sorted = Object.entries(scores)
    .sort(([, a], [, b]) => b - a)
    .filter(([, score]) => score > 0);

  if (sorted.length === 0) {
    return {
      type: 'unknown',
      confidence: 0.5,
      alternatives: [],
    };
  }

  const topType = sorted[0][0] as IncidentType;
  const topScore = sorted[0][1];
  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0);

  return {
    type: topType,
    confidence: Math.min(topScore / totalScore, 1),
    alternatives: sorted
      .slice(1, 3)
      .map(([type, score]) => ({
        type,
        confidence: Math.min(score / totalScore, 1),
      })),
  };
}
