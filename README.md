# Clinic Records

## How to open
Double-click **Start Clinic** (Start Clinic.bat). The app opens in the browser and every entry is saved by itself in
**clinic-data.json**, with one copy per day in the **backups** folder. Keep the black "Clinic Records" window open while
you work (you can minimise it) and close it at the end of the day. From VS Code you can also run: `npm start`.
Needs Node.js (already on this computer). Keep all the files and folders together.

## Folders
```
Clinic Recods/
  Start Clinic.bat        double-click this to open the app
  server.js               small local program that saves to clinic-data.json (only this computer can reach it)
  package.json            lets "npm start" work
  ClinicRecords.html      the app page
  images/                 logo and tab icon
  backups/                one copy of the records per day (made by Start Clinic)
  README.md               this guide
  css/style.css           look of the pages and the printout
  clinic-data.json        ALL YOUR RECORDS (created by the app; copy it to a pen drive)
  js/storage.js           saving inside the browser, backups, starting doctors
  js/datafile.js          saves every entry into clinic-data.json
  js/rates.js             rate list from the clinic board (change rates here)
  js/helpers.js           small helpers and form pieces
  js/excel.js             month-end Excel file (Monthly summary > Download Excel)
  js/login.js             login page (one user name and password)
  js/notes.js             tap buttons and tooth chart for doctor notes, printable tick slip
  js/router.js            pages and the top menu
  js/pages/today.js       Today page and the daily sheet
  js/pages/books.js       OPD and Treatment books and entry forms
  js/pages/tests.js       Tests (pathology) register
  js/pages/expenses.js    Expenses book
  js/pages/patients.js    Patients, patient page, balance due list
  js/pages/month.js       Monthly summary
  js/pages/doctors.js     Doctors, morning/evening duty, each doctor's patients
  js/pages/backup.js      Backup, restore and clinic settings
  js/app.js               buttons, forms and starting the app
```

## Every day
- **OPD:** search an old patient or fill in a new one. Reg no and ₹80 fee fill in. The doctor list shows only that session's doctors. Optional doctor's notes. Cash, GPay or Cash + GPay. Use **Save + add treatment** if the patient also has treatment.
- **Treatment:** pick from the rate list (grouped like the clinic board) and the amount fills in. If the patient pays only part, type the **Full charge** and **Paid now**; the rest is kept as **balance due**.
- **Balance due:** shows in red when you search or pick the patient, and on the Patients page. Click **Receive balance** when they pay.
- **X-Ray:** add as a Treatment (X-Ray / IOPA); it gets its own row on the daily sheet.
- **Tests** and **Expenses:** their own books.
- **Today:** the daily sheet with From/To reg nos, cash, GPay, balance yet to receive, expenses and balances. Print it at closing.

## Doctors
- Morning doctor changes on the **15th** of every month; set it on the Doctors page.
- Add a doctor with name, phone and Morning/Evening. **Mark as left** hides the doctor (old records stay).
- Click a doctor's name to see their patients date by date with amounts.

## Data file (clinic-data.json)
- First time: click **Create data file** in the red bar and save it in the Clinic Recods folder.
- Each day Chrome may show a yellow bar: click **Connect data file**, then **Allow**.
- Green bar = every entry is being saved in the file.
- New computer or data missing: click **Open existing data file** and choose clinic-data.json.

## Backup (every evening)
**Backup > Save backup file**, then copy the file to a pen drive or Google Drive.
To restore, choose **Backup > Choose backup file**.

## Logins and the Vision Center

- **Admin** login sees both sides. Use the **Dental / Vision** buttons at the top to switch.
- **Dental** logins see only the dental clinic. **Vision** logins see only the Vision Center.
- Admin adds, removes and resets staff logins on the **Logins** page.
- The login you used before this update is now the admin login (same user name and password).
- Vision Center pages: Today (daily report, Copy for WhatsApp), OPD (Refractive / Congestion / Routine / Other, coupon = free), Glasses orders (advance, balance, delivery), Monthly summary, Settings (name and OPD fee).

## Cloud (Supabase)
- Records and logins are kept in the clinic's Supabase project (Mumbai). The address and the publishable key are in `js/cloud-config.js`. Never put the secret or service_role key there.
- `cloud/supabase-setup.sql` creates the tables and the access rules. Dental logins only see dental records, Vision logins only see vision records, and only admin sees doctor shares. The database itself enforces this.
- Nothing is erased in the cloud: a removed record is only marked as removed, and every change is kept in `record_history`.
- No internet: entries are kept on the computer and sent automatically when it comes back. The bar at the top turns green once everything is sent.
- On the clinic PC (Start Clinic), admin's saves still write clinic-data.json and a daily backup copy.
- To go back to saving only on one computer, empty `url` and `key` in `js/cloud-config.js`.
