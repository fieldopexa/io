# Instawin Apps Script cutover

The live FSM workbook is readable by anyone with its link. Keep account credentials and the FSM login table in separate, owner-only workbooks. Work from the live Apps Script project and preserve its existing deployment URL.

## Move the FSM login table

1. Verify that the private login workbook is owner-only and that its Users tab matches the current FSM Users tab. Reconcile any changes since the copy.
2. Add the script property `FSM_PRIVATE_USERS_SHEET_ID` with the ID of the private login workbook. In `Auth.gs`, add the helper below. Replace `SpreadsheetApp.getActiveSpreadsheet()` in both `setupUsersSheet()` and `getUsersSheet_()` with `fsmPrivateUsersWorkbook_()`. Leave the visit and planning spreadsheet lookups alone.
3. Deploy a new version on the existing web app deployment. Leave `INSTAWIN_AUTH_READY` unset at this stage. Verify sign-in and user management against the private Users tab. Invalidate old sessions and cached user records during the cutover.
4. Remove the Users tab from the link-shared workbook after verifying that the deployed FSM uses the private workbook. Review any other deployed versions or scripts that still use the old tab. Removing the tab cannot revoke copies that already exist.
5. Have all seven FSM account holders set distinct, new passwords before enabling access to Instawin. Invalidate sessions after resets. Do not use a shared temporary password to protect access to Instawin.

```js
function fsmPrivateUsersWorkbook_() {
  const id = String(PropertiesService.getScriptProperties().getProperty('FSM_PRIVATE_USERS_SHEET_ID') || '').trim();
  if (!id) throw new Error('Private FSM login storage is not configured.');
  return SpreadsheetApp.openById(id);
}
```

## Connect Instawin

1. Add `InstawinAccounts.gs` to the Apps Script project. In the POST handler, add the dispatch below immediately after its existing `requireSession_` call. Keep this action out of public GET and pre-authentication dispatches.
2. Set `INSTAWIN_SHEET_ID` to the private account workbook ID. After the login cutover and password resets are verified, set `INSTAWIN_AUTH_READY` to `true`.
3. Verify that an FSE can open and copy a sample field, that an FSE edit is denied by the server, that Management can edit, and that existing Visits and Reports still work. Deploy the dashboard code from this branch after those checks.

```js
if (action === 'instawinAccounts') return json_(instawinAccounts_(user, body));
```
