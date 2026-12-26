from app import DBConnection

USERNAME = "sampat.001"  # replace with your exact username

db = DBConnection()
try:
    user = db.fetchone("SELECT id, username, target_percentage FROM users WHERE username = ?", (USERNAME,))
    if not user:
        print("User not found")
        raise SystemExit(1)

    uid = user["id"]
    print(f"User: {user['username']} (id={uid}, target={user.get('target_percentage')}%)\n")

    print("=== SCHEDULE (grouped by subject & day) ===")
    sched_rows = db.fetchall("""
        SELECT s.name AS subject, sc.day_of_week, COUNT(*) AS slots
        FROM schedule sc
        JOIN subjects s ON sc.subject_id = s.id
        WHERE sc.user_id = ?
        GROUP BY s.id, s.name, sc.day_of_week
        ORDER BY s.name, sc.day_of_week
    """, (uid,))
    days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    for r in sched_rows:
        d = days[r["day_of_week"]] if 0 <= r["day_of_week"] < 7 else r["day_of_week"]
        print(f"  {r['subject']} | {d} ({r['day_of_week']}) -> {r['slots']} slot(s)")

    print("\n=== HOLIDAYS (Jan–Apr 2027) ===")
    holidays = db.fetchall("""
        SELECT holiday_date, description
        FROM holidays
        WHERE user_id = ? AND holiday_date BETWEEN '2027-01-01' AND '2027-04-30'
        ORDER BY holiday_date
    """, (uid,))
    for h in holidays:
        print(f"  {h['holiday_date']} - {h.get('description') or ''}")

    print("\n=== ATTENDANCE_LOGS COUNTS PER SUBJECT ===")
    logs = db.fetchall("""
        SELECT
            s.name AS subject,
            SUM(CASE WHEN l.status != 'CANCELLED' THEN 1 ELSE 0 END) AS total_non_cancelled,
            SUM(CASE WHEN l.status = 'PENDING' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN l.status = 'PRESENT' THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN l.status = 'ABSENT' THEN 1 ELSE 0 END) AS absent,
            SUM(CASE WHEN l.status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled,
            MIN(l.class_date) AS min_date,
            MAX(l.class_date) AS max_date
        FROM subjects s
        LEFT JOIN attendance_logs l ON l.subject_id = s.id AND l.user_id = s.user_id
        WHERE s.user_id = ?
        GROUP BY s.id, s.name
        ORDER BY s.name
    """, (uid,))
    for row in logs:
        print(
            f"  {row['subject']}: total={row['total_non_cancelled'] or 0} "
            f"(P={row['present'] or 0}, A={row['absent'] or 0}, Pending={row['pending'] or 0}, C={row['cancelled'] or 0}) "
            f"[{row['min_date']} .. {row['max_date']}]"
        )
finally:
    db.close()