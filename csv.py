import sqlite3
import os

# 設定資料庫檔案路徑
DB_PATH = "health_local_fallback.db"

# 建立本地資料庫與資料表（僅保留最新 100 筆）
def create_database_with_limit():
    conn = sqlite3.connect(DB_PATH)
    cursor = conn.cursor()

    # 建立感測與評分資料表
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS sensor_fallback (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            timestamp TEXT NOT NULL,
            heart_rate REAL,
            spo2 REAL,
            temperature REAL,
            pressure REAL,
            altitude REAL,
            score_spo2 REAL,
            score_heart_rate REAL,
            score_average REAL
        )
    ''')

    # 建立觸發器：每插入一筆就檢查是否超過 100 筆，超過就刪除最舊的
    cursor.execute('''
        CREATE TRIGGER IF NOT EXISTS limit_sensor_fallback
        AFTER INSERT ON sensor_fallback
        BEGIN
            DELETE FROM sensor_fallback
            WHERE id NOT IN (
                SELECT id FROM sensor_fallback
                ORDER BY timestamp DESC
                LIMIT 100
            );
        END;
    ''')

    conn.commit()
    conn.close()
    return os.path.abspath(DB_PATH)

# 建立資料庫並回傳絕對路徑
db_path_created = create_database_with_limit()
db_path_created
