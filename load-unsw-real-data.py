#!/usr/bin/env python3
"""
Load UNSW-NB15 dataset from CSV files and train ML model
This script processes real network security data and creates incidents
"""

import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
import pickle
import os
import sys
from pathlib import Path

# Configuration
CSV_DIR = Path("/mnt/desktop/ai_incident_management_v3/CSV Files")
MODEL_DIR = Path("ml_models")
MODEL_FILE = MODEL_DIR / "incident_classifier_real.pkl"
ENCODER_FILE = MODEL_DIR / "label_encoder_real.pkl"

# Ensure model directory exists
MODEL_DIR.mkdir(exist_ok=True)

# Attack categories mapping
ATTACK_CATEGORIES = {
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
}

def load_unsw_data():
    """Load UNSW-NB15 dataset from CSV files"""
    print("📥 Loading UNSW-NB15 dataset...")
    
    csv_files = [
        CSV_DIR / "UNSW-NB15_1.csv",
        CSV_DIR / "UNSW-NB15_2.csv",
        CSV_DIR / "UNSW-NB15_3.csv",
        CSV_DIR / "UNSW-NB15_4.csv",
    ]
    
    dfs = []
    for csv_file in csv_files:
        if csv_file.exists():
            print(f"  Loading {csv_file.name}...")
            df = pd.read_csv(csv_file, low_memory=False)
            dfs.append(df)
            print(f"    ✓ Loaded {len(df)} rows")
        else:
            print(f"  ⚠️  File not found: {csv_file}")
    
    if not dfs:
        print("❌ No CSV files found!")
        return None
    
    # Combine all dataframes
    data = pd.concat(dfs, ignore_index=True)
    print(f"\n✅ Total rows loaded: {len(data)}")
    print(f"   Columns: {list(data.columns)[:10]}...")
    
    return data

def preprocess_data(data):
    """Preprocess UNSW-NB15 data"""
    print("\n🔧 Preprocessing data...")
    
    # Select relevant features
    feature_cols = [
        'srcip', 'sport', 'dstip', 'dsport', 'proto', 'state',
        'dur', 'sbytes', 'dbytes', 'sttl', 'dttl', 'sloss', 'dloss',
        'service', 'Sload', 'Dload', 'Spkts', 'Dpkts', 'swin', 'dwin',
        'smeansz', 'dmeansz', 'trans_depth', 'res_bdy_len',
        'Sjit', 'Djit', 'Sintpkt', 'Dintpkt', 'tcprtt', 'synack', 'ackdat',
        'is_sm_ips_ports', 'ct_state_ttl', 'ct_flw_http_mthd',
        'is_ftp_login', 'ct_ftp_cmd', 'ct_srv_src', 'ct_srv_dst',
        'ct_dst_ltm', 'ct_src_ltm', 'ct_src_dport_ltm',
        'ct_dst_sport_ltm', 'ct_dst_src_ltm', 'attack_cat', 'Label'
    ]
    
    # Filter to available columns
    available_cols = [col for col in feature_cols if col in data.columns]
    data = data[available_cols].copy()
    
    # Handle missing values
    data = data.fillna(0)
    
    # Encode categorical variables
    le_dict = {}
    categorical_cols = ['srcip', 'dstip', 'proto', 'state', 'service', 'attack_cat']
    
    for col in categorical_cols:
        if col in data.columns:
            le = LabelEncoder()
            data[col] = le.fit_transform(data[col].astype(str))
            le_dict[col] = le
    
    # Map attack categories
    if 'attack_cat' in data.columns:
        data['attack_type'] = data['attack_cat'].apply(
            lambda x: ATTACK_CATEGORIES.get(x, 'generic_attack')
        )
    
    print(f"✅ Preprocessed {len(data)} records")
    print(f"   Features: {len(available_cols)}")
    
    return data, le_dict

def train_model(data):
    """Train Random Forest classifier"""
    print("\n🤖 Training ML model...")
    
    # Prepare features and target
    feature_cols = [col for col in data.columns if col not in ['attack_cat', 'attack_type', 'Label']]
    X = data[feature_cols].fillna(0)
    y = data['Label']
    
    # Split data
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    
    print(f"  Training set: {len(X_train)} samples")
    print(f"  Test set: {len(X_test)} samples")
    
    # Train model
    model = RandomForestClassifier(
        n_estimators=100,
        max_depth=20,
        min_samples_split=10,
        min_samples_leaf=5,
        random_state=42,
        n_jobs=-1
    )
    
    model.fit(X_train, y_train)
    
    # Evaluate
    train_score = model.score(X_train, y_train)
    test_score = model.score(X_test, y_test)
    
    print(f"\n✅ Model trained!")
    print(f"   Training accuracy: {train_score:.2%}")
    print(f"   Test accuracy: {test_score:.2%}")
    
    # Feature importance
    feature_importance = pd.DataFrame({
        'feature': feature_cols,
        'importance': model.feature_importances_
    }).sort_values('importance', ascending=False)
    
    print(f"\n📊 Top 10 important features:")
    for idx, row in feature_importance.head(10).iterrows():
        print(f"   {row['feature']}: {row['importance']:.4f}")
    
    return model, X_test, y_test

def save_model(model):
    """Save trained model"""
    print(f"\n💾 Saving model to {MODEL_FILE}...")
    
    MODEL_DIR.mkdir(exist_ok=True)
    
    with open(MODEL_FILE, 'wb') as f:
        pickle.dump(model, f)
    
    print(f"✅ Model saved!")

def main():
    """Main execution"""
    print("=" * 60)
    print("UNSW-NB15 Dataset Loader & ML Model Trainer")
    print("=" * 60)
    
    # Load data
    data = load_unsw_data()
    if data is None:
        return False
    
    # Preprocess
    data, le_dict = preprocess_data(data)
    
    # Train model
    model, X_test, y_test = train_model(data)
    
    # Save model
    save_model(model)
    
    print("\n" + "=" * 60)
    print("✅ UNSW-NB15 dataset loaded and model trained successfully!")
    print("=" * 60)
    print("\nNext steps:")
    print("1. Run: node seed-unsw-real-data.mjs")
    print("2. This will load incidents into the database")
    print("3. Start the app: pnpm dev")
    print("=" * 60)
    
    return True

if __name__ == "__main__":
    try:
        success = main()
        sys.exit(0 if success else 1)
    except Exception as e:
        print(f"\n❌ Error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
