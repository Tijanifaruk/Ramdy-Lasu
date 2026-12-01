Build a LASU Offline Attendance & 70% Eligibility Tracker—a small, two-mode website (Progressive Web App) focused strictly on recording class check-ins offline, syncing when online, and tracking the 70% exam rule.
Exact Scope (3 Small Screens)
 * Lecturer Screen
   * Enter course code, class date, and a short lecture code (e.g., CSC333-09)
   * View the list of students checked in for that class (stored locally on the device if offline)
   * Click Sync Now (or auto-sync when internet returns) to push saved records to the server and export a CSV list
 * Student Check-In Screen
   * Enter Matric Number and the Lecture Code given in class
   * Save check-in locally even with no internet, showing Saved Offline until synced(firebase for the later online sync), then Synced
 * 70% Eligibility Lookup Screen
   * Enter a Matric Number to see classes attended out of total classes held, current attendance percentage, and a clear Eligible (70%+) or Below 70% status
Why This Is Unambiguous
 * No Bluetooth/BLE headaches in browsers—just a simple lecture code + local offline queue + server sync.
 * Directly tied to your project—solves slow paper sheets, failed online forms during bad network, and 70% exam tracking in one tiny app.


CORE VERIFICATION (offline, no internet needed)
1. Unique Lecture Code — lecturer generates 6-digit code per session; student enters it to check in
2. BLE Proximity Check — student's phone must detect lecturer's device via Bluetooth Low Energy (proves physical presence)
3. Device Binding — one student account locked to one device ID (blocks phone sharing)
4. Time-Window Lock — code valid only during lecture window (e.g. first 10 mins); expires when session closes
5. Duplicate Detection — block same student checking in twice for one session

STUDENT MODULE
19. Login with matric number + PIN/password
20. Offline profile + enrolled courses cache
21. Check in via lecture code + BLE (≤5 seconds, ≤3 taps)
22. View attendance % per course
23. 70% eligibility status: Safe / At Risk / Ineligible
24. Attendance history (synced + pending)
25. Online/Offline/Pending Sync indicator 
LECTURER MODULE
26. Create lecture session (course, venue, date/time) → generates lecture code
27. Open BLE broadcast for session
28. Live roster of checked-in students (works offline)
29. Manual override (mark present/absent with reason — audit-logged)
30. Proxy flag (highlight suspicious check-ins)
31. Export attendance report (CSV/PDF, offline)
32. Close/finalize session
