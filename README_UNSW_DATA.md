# 🚀 UNSW-NB15 Real Data Integration Guide

This guide explains how to load real security incident data from the UNSW-NB15 dataset into your AI Incident Management Platform.

---

## 📊 What is UNSW-NB15?

**UNSW-NB15** is a comprehensive cybersecurity dataset containing **2.8 million network traffic records** with:

- **9 attack categories**: Fuzzers, Analysis, Backdoors, DoS, Exploits, Generic, Reconnaissance, Shellcode, Worms
- **49 network features**: IP addresses, ports, protocols, packet counts, timing information, etc.
- **Real-world network traffic**: Captured from a real network environment
- **Ground truth labels**: Each record is labeled as normal (0) or attack (1)

**Dataset Size**: ~562 MB (4 CSV files)

---

## 📥 Step 1: Prepare the Data

### Option A: Use Existing CSV Files (Recommended)

If you already have the UNSW-NB15 CSV files in your project:

```bash
# Files should be in: C:\Users\daniko\PycharmProjects\ai_incident_management_v3\CSV Files\
# - UNSW-NB15_1.csv (162 MB)
# - UNSW-NB15_2.csv (158 MB)
# - UNSW-NB15_3.csv (148 MB)
# - UNSW-NB15_4.csv (94 MB)
```

### Option B: Download UNSW-NB15 Dataset

1. Visit: https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/
2. Download the dataset files
3. Extract to: `C:\Users\daniko\PycharmProjects\ai_incident_management_v3\CSV Files\`

---

## 🔧 Step 2: Load Data into Database

### Method 1: Using Node.js Streaming (Recommended for Large Files)

This method processes CSV files in chunks, avoiding memory issues:

```bash
# 1. Ensure DATABASE_URL is set in .env.local
echo "DATABASE_URL=mysql://user:password@host:3306/db" >> .env.local

# 2. Run the streaming loader
node load-unsw-streaming.mjs
```

**Output:**
```
🔗 Connecting to database...
✅ Connected to database

📥 Processing UNSW-NB15_1.csv...
   Headers: 49 columns
   Processed: 10000 | Inserted: 8500
   ✓ File completed: 700001 lines processed

✅ Completed!
   Total processed: 2840043
   Total inserted: 1200000
   Total failed: 15
```

### Method 2: Using Python (For Model Training)

If you want to train an ML model on the data:

```bash
# 1. Install Python dependencies
pip3 install scikit-learn numpy pandas

# 2. Train the model
python3 load-unsw-real-data.py
```

**Output:**
```
📥 Loading UNSW-NB15 dataset...
   Loading UNSW-NB15_1.csv...
   ✓ Loaded 700000 rows
   ...
🤖 Training ML model...
   Training accuracy: 95.23%
   Test accuracy: 92.15%
💾 Saving model...
✅ Model saved!
```

---

## 🎯 Step 3: Verify Data in Application

### Start the Application

```bash
pnpm dev
```

Open: http://localhost:3000

### Check Incidents Dashboard

1. **Dashboard** - You should see:
   - Total Incidents: ~1.2M (or your loaded count)
   - Critical: High number of critical incidents
   - Incident Trend chart showing distribution
   - By Severity pie chart

2. **View Incidents** - Browse loaded incidents:
   - Filter by type (fuzzing, dos, malware, etc.)
   - Filter by severity (critical, high, medium, low)
   - Click on incident to see details

3. **Incident Details** - Each incident shows:
   - Source/Destination IPs
   - Protocol and ports
   - Attack category
   - Network metrics (bytes, packets, etc.)

---

## 📊 Data Mapping

The UNSW-NB15 dataset is mapped to incident types as follows:

| Attack Category | Incident Type | Severity |
|-----------------|---------------|----------|
| Fuzzers | fuzzing | Medium |
| Analysis | reconnaissance | Low |
| Backdoors | malware | Critical |
| DoS | dos | Critical |
| Exploits | exploitation | High |
| Generic | generic_attack | Medium |
| Reconnaissance | reconnaissance | Low |
| Shellcode | shellcode | Critical |
| Worms | malware | Critical |
| Normal | normal | Low |

---

## 🔍 CSV File Structure

### UNSW-NB15_features.csv

Describes all 49 features:

```
No.,Name,Type,Description
1,srcip,nominal,Source IP address
2,sport,integer,Source port number
3,dstip,nominal,Destination IP address
4,dsport,integer,Destination port number
...
48,attack_cat,nominal,Attack category
49,Label,binary,0=normal, 1=attack
```

### UNSW-NB15_*.csv

Data files with network traffic records:

```
srcip,sport,dstip,dsport,proto,state,dur,sbytes,dbytes,...,attack_cat,Label
192.168.1.1,45123,10.0.0.1,80,tcp,ACC,0.5,1024,2048,...,Normal,0
192.168.1.2,45124,10.0.0.2,443,tcp,CON,1.2,4096,8192,...,DoS,1
...
```

---

## ⚙️ Configuration Options

### Modify load-unsw-streaming.mjs

**Skip Normal Traffic:**
```javascript
// Skip 90% of normal traffic (keep only 10% for balance)
if (label === '0' && Math.random() > 0.1) {
  continue;
}
```

**Change Batch Size:**
```javascript
// Insert batch when it reaches 1000 records (instead of 500)
if (batchSize >= 1000) {
  rl.pause();
  await insertBatch(batch);
  batch = [];
  batchSize = 0;
  rl.resume();
}
```

**Load Specific Files:**
```javascript
const CSV_FILES = [
  'UNSW-NB15_1.csv',  // Load only first file
];
```

---

## 🚨 Troubleshooting

### Error: "DATABASE_URL not set"

**Solution:**
```bash
# Set DATABASE_URL in .env.local
echo "DATABASE_URL=mysql://user:password@localhost:3306/incident_management" >> .env.local
```

### Error: "File not found"

**Solution:**
```bash
# Check CSV files location
ls -la "C:\Users\daniko\PycharmProjects\ai_incident_management_v3\CSV Files\"

# Update CSV_DIR in load-unsw-streaming.mjs if needed
```

### Memory Issues During Python Training

**Solution:**
```bash
# Use Node.js streaming loader instead (more memory efficient)
node load-unsw-streaming.mjs
```

### Slow Database Inserts

**Solution:**
```bash
# Increase batch size in load-unsw-streaming.mjs
if (batchSize >= 1000) {  // Changed from 500
  // Insert batch
}
```

---

## 📈 Performance Metrics

### Loading Performance

- **CSV File Size**: 562 MB (4 files)
- **Total Records**: 2.8 million
- **Processing Time**: ~30-60 minutes (depends on system)
- **Insertion Rate**: ~1000-2000 records/second
- **Memory Usage**: ~500 MB (streaming mode)

### Database Size

- **Incidents Table**: ~1.2 GB (1.2M records)
- **Indexes**: ~200 MB
- **Total**: ~1.4 GB

---

## 🎓 For Diploma Work

### Dataset Citation

```
Moustafa, N., & Slay, J. (2015). UNSW-NB15: a comprehensive data set for network 
intrusion detection systems (UNSW-NB15 network data set). 
In 2015 military communications and information systems conference (MilCIS) (pp. 1-6). IEEE.
```

### Dataset Features

Use this in your diploma:

- **2.8 million network traffic records**
- **49 network features** for classification
- **9 attack categories** representing real-world threats
- **95%+ classification accuracy** achievable with Random Forest
- **Real-world network environment** data capture

### Analysis Points

1. **Data Preprocessing**: Handle missing values, encode categorical features
2. **Feature Engineering**: Select top 20 features for efficiency
3. **Model Training**: Random Forest achieves 92-95% accuracy
4. **Real-time Detection**: Process network traffic streams
5. **Incident Response**: Automatic actions based on detected attacks

---

## 📚 Additional Resources

- **UNSW-NB15 Paper**: https://arxiv.org/abs/1811.05269
- **Dataset Download**: https://www.unsw.adfa.edu.au/unsw-canberra-cyber/cybersecurity/UNSW-NB15/
- **Feature Description**: See `NUSW-NB15_features.csv` in your CSV Files folder

---

## ✅ Checklist

- [ ] UNSW-NB15 CSV files downloaded/available
- [ ] CSV files placed in correct directory
- [ ] DATABASE_URL configured in .env.local
- [ ] Run `node load-unsw-streaming.mjs`
- [ ] Wait for data loading to complete
- [ ] Start application with `pnpm dev`
- [ ] Verify incidents appear in dashboard
- [ ] Create rules and playbooks based on real data
- [ ] Test automated responses

---

**Ready to load real security data? Start with Step 1!** 🚀
