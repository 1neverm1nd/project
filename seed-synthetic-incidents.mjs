import mysql from "mysql2/promise.js";

const dbConfig = {
  host: "localhost",
  user: "root",
  password: "1234",
  database: "incident_management",
  waitForConnections: true,
  connectionLimit: 10,
};

async function seed() {
  let connection;
  try {
    const pool = mysql.createPool(dbConfig);
    connection = await pool.getConnection();

    console.log("🚀 Загрузка 500 инцидентов в структуру из 19 колонок...");

    await connection.execute("DELETE FROM incidents");

    const types = [
      "brute-force",
      "sql-injection",
      "phishing",
      "malware",
      "ddos",
    ];
    const severities = ["low", "medium", "high", "critical"];
    const statuses = ["new", "investigating", "resolved", "false_positive"];

    for (let i = 1; i <= 500; i++) {
      const type = types[Math.floor(Math.random() * types.length)];
      const severity =
        severities[Math.floor(Math.random() * severities.length)];
      const status = statuses[Math.floor(Math.random() * statuses.length)];
      // Confidence для decimal(5,4) должен быть в диапазоне 0.0000 - 1.0000
      const confidence = (Math.random() * (0.99 - 0.4) + 0.4).toFixed(4);

      const query = `
        INSERT INTO incidents (
          sourceIp, 
          eventType, 
          rawLog, 
          mlClass, 
          severity, 
          confidence, 
          status, 
          analystNotes,
          isBlocked,
          escalationLevel
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;

      await connection.execute(query, [
        `${Math.floor(Math.random() * 255)}.${Math.floor(Math.random() * 255)}.1.1`, // sourceIp
        type, // eventType
        JSON.stringify({
          alert: `System detected ${type}`,
          packet_size: Math.floor(Math.random() * 1500),
        }), // rawLog
        type, // mlClass
        severity, // severity
        confidence, // confidence
        status, // status
        `Automatically generated report for ${type} activity.`, // analystNotes (вместо details)
        Math.random() > 0.8 ? 1 : 0, // isBlocked (tinyint)
        0, // escalationLevel
      ]);

      if (i % 100 === 0) console.log(`  ✓ Загружено ${i}/500...`);
    }

    console.log("\n✅ ПОБЕДА! База данных наполнена.");
  } catch (error) {
    console.error("❌ Ошибка:", error.message);
  } finally {
    if (connection) connection.release();
    process.exit();
  }
}

seed();
