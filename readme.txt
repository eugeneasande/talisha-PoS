ASAX CLOUD - IMEI Management Suite v2

1) BACKEND: open bknd.gs, copy ALL of it into your Apps Script project (replace the old code).
   Deploy > Manage deployments > Edit > New version > Deploy.
   Then add users in the "Users" sheet (created automatically):
   Username | Password | Full Name | Role (Admin/User) | Status (Active/Disabled)

2) FRONTEND: upload these to your website, keeping the folders:
   index.html
   styles/app.css
   scripts/config.js        <- your Apps Script URL lives here
   scripts/asax-auth.js
   scripts/app.js
   scripts/link-manager.js
   scripts/report-viewer.js

3) DELETE old files from the server: scripts/boot.js, scripts/share-admin.js, scripts/share-view.js
4) Hard refresh: Ctrl+Shift+R
