import csv
import random
from datetime import datetime, timedelta

def get_random_date(start_date, end_date):
    delta = end_date - start_date
    random_days = random.randint(0, delta.days)
    date = start_date + timedelta(days=random_days)
    return date.strftime('%Y-%m-%d')

def get_random_time():
    hour = random.randint(0, 23)
    minute = random.randint(0, 59)
    return f"{hour:02d}:{minute:02d}"

def get_random_heart_rate():
    return random.randint(90, 100)

def generate_csv(filename='heart_rate_data.csv', rows=1000):
    start_date = datetime.strptime('2025-01-01', '%Y-%m-%d')
    end_date = datetime.strptime('2025-03-22', '%Y-%m-%d')

    with open(filename, 'w', newline='') as csvfile:
        writer = csv.writer(csvfile)
        writer.writerow(['date', 'time', 'bloodOxygen'])

        for _ in range(rows):
            row = [
                get_random_date(start_date, end_date),
                get_random_time(),
                get_random_heart_rate()
            ]
            writer.writerow(row)

    print(f"✅ 已成功產生 {rows} 筆資料到 {filename}")

# 執行產生
generate_csv()
