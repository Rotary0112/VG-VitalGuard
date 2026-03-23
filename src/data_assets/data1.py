import csv
import json

# 路徑可以根據你的實際位置調整
csv_path = "data_assets/bloodOxygen_data.csv"
json_path = "data_assets/bloodOxygen_data.json"

data = []
with open(csv_path, newline='', encoding='utf-8') as csvfile:
    reader = csv.DictReader(csvfile)
    for row in reader:
        # 將欄位名稱轉為 date/time/heart_rate
        data.append({
            "date": row["date"],
            "time": row["time"],
            "bloodOxygen": int(row["bloodOxygen"])
        })

with open(json_path, "w", encoding='utf-8') as jsonfile:
    json.dump(data, jsonfile, indent=2, ensure_ascii=False)

print("✅ 轉換完成！")
