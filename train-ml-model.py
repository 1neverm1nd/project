#!/usr/bin/env python3

"""
Скрипт для обучения ML-модели классификации инцидентов безопасности
Использует Random Forest для классификации типов инцидентов
Сохраняет модель в формате pickle для использования в приложении

Использование: python3 train-ml-model.py
"""

import json
import pickle
import os
import argparse
from datetime import datetime
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.ensemble import RandomForestClassifier
from sklearn.pipeline import Pipeline
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score
import numpy as np

# Создаем директорию для моделей если её нет
os.makedirs('ml_models', exist_ok=True)

# Датасет для обучения - примеры инцидентов с их типами
TRAINING_DATA = [
    # Brute-force атаки
    ("Multiple failed login attempts from 192.168.1.100", "brute-force"),
    ("15 failed SSH authentication attempts", "brute-force"),
    ("Dictionary attack on web application login", "brute-force"),
    ("Credential stuffing attempt detected", "brute-force"),
    ("Rapid authentication failures from single source", "brute-force"),
    ("Failed login attempts exceeding threshold", "brute-force"),
    ("Brute force attack on FTP service", "brute-force"),
    ("Multiple password guessing attempts", "brute-force"),
    
    # SQL Injection
    ("SQL injection attempt in login form", "sql-injection"),
    ("Malicious SQL query detected in request", "sql-injection"),
    ("SQL injection payload in search parameter", "sql-injection"),
    ("Database query manipulation detected", "sql-injection"),
    ("Suspicious SQL syntax in user input", "sql-injection"),
    ("SQL injection in product ID parameter", "sql-injection"),
    ("Union-based SQL injection detected", "sql-injection"),
    
    # Phishing
    ("Phishing email detected with malicious link", "phishing"),
    ("Suspicious email impersonating company domain", "phishing"),
    ("Phishing campaign targeting employees", "phishing"),
    ("Malicious attachment in email", "phishing"),
    ("Social engineering attempt detected", "phishing"),
    ("Fake login page detected", "phishing"),
    ("Credential harvesting email", "phishing"),
    
    # Malware
    ("Malware signature detected in file", "malware"),
    ("Suspicious executable downloaded", "malware"),
    ("Ransomware behavior detected", "malware"),
    ("Trojan infection confirmed", "malware"),
    ("Rootkit installation attempt", "malware"),
    ("Virus detected in system", "malware"),
    ("Worm propagation detected", "malware"),
    
    # DDoS
    ("DDoS attack from multiple sources", "ddos"),
    ("Volumetric attack detected", "ddos"),
    ("Protocol-based DDoS attack", "ddos"),
    ("Application layer DDoS detected", "ddos"),
    ("Botnet activity detected", "ddos"),
    ("Traffic spike 10x normal", "ddos"),
    ("Distributed denial of service attack", "ddos"),
    
    # Privilege Escalation
    ("Unauthorized privilege escalation attempt", "privilege-escalation"),
    ("Sudo abuse detected", "privilege-escalation"),
    ("Privilege escalation vulnerability exploited", "privilege-escalation"),
    ("Admin account compromise suspected", "privilege-escalation"),
    ("Unauthorized access to restricted resources", "privilege-escalation"),
    ("Local privilege escalation detected", "privilege-escalation"),
    
    # Data Exfiltration
    ("Unusual data transfer detected", "data-exfiltration"),
    ("Large file upload to external server", "data-exfiltration"),
    ("Sensitive data access from unauthorized user", "data-exfiltration"),
    ("Data exfiltration via cloud storage", "data-exfiltration"),
    ("Confidential files copied to USB drive", "data-exfiltration"),
    ("Bulk data download detected", "data-exfiltration"),
    
    # Unauthorized Access
    ("Unauthorized access to system resources", "unauthorized-access"),
    ("User accessing files outside their permissions", "unauthorized-access"),
    ("Unauthorized database access", "unauthorized-access"),
    ("Suspicious account activity detected", "unauthorized-access"),
    ("Unauthorized administrative access", "unauthorized-access"),
    ("Access from unusual location", "unauthorized-access"),
    
    # Port Scanning
    ("Network port scanning detected", "port-scanning"),
    ("Reconnaissance activity detected", "port-scanning"),
    ("Nmap scan detected", "port-scanning"),
    ("Vulnerability scanning detected", "port-scanning"),
    ("Network enumeration activity", "port-scanning"),
    ("Service discovery scan detected", "port-scanning"),
    
    # Vulnerability Exploit
    ("Known vulnerability exploitation attempt", "vulnerability-exploit"),
    ("Zero-day exploit detected", "vulnerability-exploit"),
    ("Buffer overflow attack detected", "vulnerability-exploit"),
    ("Exploit kit activity detected", "vulnerability-exploit"),
    ("Vulnerability scanner activity", "vulnerability-exploit"),
    ("CVE exploitation attempt", "vulnerability-exploit"),
]

def load_labeled_data(json_path: str):
    """
    Loads analyst-labeled incidents exported by `scripts/export-labeled-incidents.ts`.

    Expected JSON format: list of objects:
      { incidentId: number, timestamp: string|null, text: string, label: string }
    """
    with open(json_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    samples = []
    if not isinstance(data, list):
        return samples

    for item in data:
        if not isinstance(item, dict):
            continue

        text = item.get("text")
        label = item.get("label")
        if isinstance(text, str) and isinstance(label, str) and text.strip():
            samples.append((text, label))

    return samples

def train_model():
    """Обучает ML-модель на датасете"""

    parser = argparse.ArgumentParser(description="Train incident classifier model.")
    parser.add_argument(
        "--labeled-data",
        type=str,
        default=None,
        help="Path to labeled incidents JSON export file (ml_models/labeled_incidents.json).",
    )
    args = parser.parse_args()

    print("Starting ML model training...\n")
    
    # Разделяем данные
    training_data = list(TRAINING_DATA)
    labeled_samples = []
    if args.labeled_data:
        if not os.path.exists(args.labeled_data):
            raise FileNotFoundError(f"labeled-data file not found: {args.labeled_data}")
        labeled_samples = load_labeled_data(args.labeled_data)
        training_data.extend(labeled_samples)

    texts = [item[0] for item in training_data]
    labels = [item[1] for item in training_data]
    
    print(f"Dataset: {len(texts)} samples")
    print(f"Classes: {set(labels)}\n")
    if labeled_samples:
        print(f"Added labeled samples: {len(labeled_samples)}\n")
    
    # Разделяем на training и testing наборы
    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.2, random_state=42
    )
    
    print(f"Training set: {len(X_train)} samples")
    print(f"Test set: {len(X_test)} samples\n")
    
    # Создаем pipeline: TF-IDF + Random Forest
    print("Building pipeline (TF-IDF + Random Forest)...")
    
    pipeline = Pipeline([
        ('tfidf', TfidfVectorizer(
            max_features=1000,
            stop_words='english',
            ngram_range=(1, 2),
            min_df=1,
            max_df=0.9
        )),
        ('classifier', RandomForestClassifier(
            n_estimators=100,
            max_depth=20,
            random_state=42,
            n_jobs=-1
        ))
    ])
    
    # Обучаем модель
    print("Training model (may take 30-60 seconds)...\n")
    pipeline.fit(X_train, y_train)
    
    # Оцениваем на test наборе
    print("Evaluating model on test set:\n")
    y_pred = pipeline.predict(X_test)
    
    accuracy = accuracy_score(y_test, y_pred)
    print(f"Accuracy: {accuracy:.2%}\n")
    
    print("Detailed classification report:\n")
    print(classification_report(y_test, y_pred))
    
    # Сохраняем модель
    model_path = 'ml_models/incident_classifier.pkl'
    print(f"Saving model to {model_path}...")
    
    with open(model_path, 'wb') as f:
        pickle.dump(pipeline, f)
    
    print("Model saved!\n")
    
    # Сохраняем метаданные модели
    metadata = {
        'accuracy': float(accuracy),
        'classes': list(set(labels)),
        'training_samples': len(X_train),
        'test_samples': len(X_test),
        'model_type': 'RandomForest + TF-IDF',
        'created_at': datetime.utcnow().isoformat(),
        'labeled_samples': len(labeled_samples),
    }
    
    metadata_path = 'ml_models/model_metadata.json'
    with open(metadata_path, 'w') as f:
        json.dump(metadata, f, indent=2)
    
    print(f"Metadata saved to {metadata_path}\n")
    
    # Тестируем модель на примерах
    print("Testing model on examples:\n")
    
    test_examples = [
        "Multiple failed login attempts from 192.168.1.50",
        "SELECT * FROM users WHERE 1=1",
        "Click here to verify your account",
        "Malware detected in downloaded file",
        "Traffic spike 100x normal from botnet",
    ]
    
    for example in test_examples:
        prediction = pipeline.predict([example])[0]
        confidence = max(pipeline.predict_proba([example])[0])
        print(f"  Example: '{example}'")
        print(f"     Type: {prediction} (confidence: {confidence:.1%})\n")
    
    print("Training complete!\n")
    print("Model is ready for use in the app")

if __name__ == '__main__':
    try:
        train_model()
    except Exception as e:
        print(f"ERROR: {e}")
        exit(1)
