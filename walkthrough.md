# Security Summary

**Reviewed Files**: 16 (`index.html`, `server.js`, `sw.js`, `netlify.toml`, `firestore.rules`, `package.json`, `js/app.js`, `js/config.js`, `js/state.js`, `js/finance.js`, `js/ui-helpers.js`, `js/storage.js`, `js/render-deals.js`, `js/render-hubs.js`, `lang/ar.js`, `lang/en.js`)
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Missing `.gitignore` | `.gitignore` | — | `.env` existed in the project root without a `.gitignore` exclusion file. | Medium | Fixed | Added `.gitignore` excluding `.env` and `.env.*` (keeping `.env.example` allowed) plus `.env.example` with empty variable placeholders. |
| Raw HTML in Toast Notifications | `js/ui-helpers.js` | 61 | Notification messages were inserted via `innerHTML`, risking script injection if dynamic text contained HTML. | Medium | Fixed | Switched toast text rendering to `textContent` and restricted `customIcon` to strict FontAwesome icon tags. |
| Image Upload & SVG Data URI Handling | `js/render-deals.js`, `js/storage.js` | 998, 1037 | Check image upload lacked pre-read MIME and file size checks, and loaded image validation matched `data:image/` (including SVG payloads). | Medium | Fixed | Enforced raster image MIME validation, 10 MB upload cap, and strict raster base64 data URI validation (`jpeg`/`jpg`/`png`/`webp`/`gif`) on load and display; added 5 MB and `.json`/`.csv` checks on data import. |
| Unchecked Avatar Photo URL Scheme | `js/storage.js` | 112 | Profile photo URLs were assigned to `<img>` without validating the URL scheme. | Low | Fixed | Added `isSafeHttpUrl` check permitting only `https:` and `http:` URLs. |
| Partial Security Headers & CSP Baseline | `server.js`, `netlify.toml` | 32, 71 | Missing `Permissions-Policy`, `Cross-Origin-Opener-Policy`, production HSTS, and safe `Content-Security-Policy` directive (`object-src 'none'; base-uri 'self'; form-action 'self'`), and internal docs/rules paths weren't blocked on Netlify. | Low | Fixed | Added `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, safe CSP baseline in `server.js` & `netlify.toml`, HSTS in `netlify.toml`, and 404 blocks for `/firestore.rules` and `/walkthrough.md`. |
| Missing Firestore Rules Specification | `firestore.rules` | — | No checked-in Firestore security rules file guaranteeing owner-only access and document schema limits. | High | Fixed | Created `/firestore.rules` restricting `users_data/{userId}` reads/writes/deletes strictly to `request.auth.uid == userId`, validating keys (`my_list`, `settings`, `activity_log`) and types, capping `activity_log` to 50 items, and denying all other paths by default. |
| Unthrottled Client Login & Weak New Signup Policy | `js/storage.js` | 731, 769 | Client login allowed unlimited rapid retries before Firebase throttling kicked in, and new signups only required 6 characters. | Medium | Fixed | Added a 30-second client cooldown after 5 failed password attempts (or `auth/too-many-requests`), and strengthened `signup()` to require at least 8 characters with both a letter and a digit while keeping `login()` compatible with legacy 6-character accounts. |
| Missing Idle Session Lock | `js/storage.js`, `js/state.js`, `index.html` | 147, 12 | Signed-in sessions stayed open indefinitely on shared devices even after prolonged inactivity. | Medium | Fixed | Added configurable idle timeout (`sessionTimeoutMinutes`: default `30` min; `0`/`15`/`30`/`60`) tracked across pointer, keyboard, touch, scroll, and page visibility transitions; flushes pending saves and locks cleanly back to the login overlay without deleting local records. |
| No Automatic Rolling Backups | `js/storage.js`, `js/ui-helpers.js`, `index.html` | 94, 491 | Backups were purely manual, risking data loss before bulk imports or unexpected changes. | Medium | Fixed | Added rolling local snapshots (up to 5 per account) auto-captured daily and forced immediately before `importData()` replacement, with one-click download and restore controls in Settings. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Static File Exposure & Path Traversal | `server.js`, `netlify.toml` | `isAllowedPublicPath` and Netlify redirect rules block `.env`, `server.js`, `package.json`, `firestore.rules`, `walkthrough.md`, dotfiles, and parent path traversal (`..`), returning `403`/`404`. |
| HTML & JS Argument Escaping | `js/state.js`, `js/render-deals.js`, `js/render-hubs.js` | Client names, deal titles, notes, tags, and partner names are escaped with `escapeHTML` and `jsArg` before rendering. |
| CSV Formula Neutralization | `js/storage.js` | `downloadCsv` prefixes leading `=`, `+`, `-`, `@` characters with `'` to prevent spreadsheet formula execution. |
| Account Isolation & Error Mapping | `js/storage.js`, `firestore.rules` | Authenticated reads/writes target `users_data/{uid}` only; Firebase error codes are mapped to user-friendly messages via `mapAuthError`. |
| Dependency Surface | `package.json` | Zero third-party npm packages installed (`dependencies` and `devDependencies` empty), eliminating npm package supply-chain exposure. |

## PoC Verification

### 1. HTML Injection in Toast Messages
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe HTML Rendering in Notifications |
| Impact | Medium |
| Affected File | `js/ui-helpers.js` |
| Test Scenario | `showToast('<img src=x onerror=alert(1)>', 'info', 2300, '<script>evil()</script>')` |

#### How It Was Fixed
Toast message text is now written via `textContent` on `.toast-text`, and `customIcon` is checked against a strict regular expression allowing only FontAwesome `<i>` icon tags.

#### Conclusion
**Fix Verified** - Neither `msg` nor `customIcon` can inject executable HTML or event handlers into the DOM.

### 2. SVG / Non-Image Upload & Malformed Data URI
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated File Upload / Unsafe Data URI |
| Impact | Medium |
| Affected File | `js/render-deals.js`, `js/storage.js` |
| Test Scenario | Uploading an `image/svg+xml` file or loading `data:image/svg+xml;base64,...` in `normalizeLoadedPersons` |

#### How It Was Fixed
`handleImageUpload` validates `file.type` against raster MIME types and `file.size <= 10 MB` before invoking `FileReader`, while `isSafeRasterDataUrl` accepts only base64-encoded `jpeg`/`jpg`/`png`/`webp`/`gif` data URIs.

#### Conclusion
**Fix Verified** - Non-raster uploads and SVG data URIs are rejected before reading or rendering.

### 3. Login Cooldown, Strong Signup & Idle Session Lock
#### Summary
| Field | Value |
|---|---|
| Issue Type | Brute-Force Retry Exposure & Unbounded Idle Session |
| Impact | Medium |
| Affected File | `js/storage.js`, `js/state.js` |
| Test Scenario | 5 consecutive failed `login()` calls, `signup()` with `"123456"`, and idle timeout trigger (`handleIdleExpiration`) |

#### How It Was Fixed
Five consecutive authentication errors set a 30-second client cooldown blocking further network calls until the timer expires. New account registration requires at least 8 alphanumeric characters containing both letters and numbers while leaving existing `login()` accounts unaffected. Inactivity beyond `sessionTimeoutMinutes` flushes pending data and signs out cleanly back to the login screen without removing local records.

#### Conclusion
**Fix Verified** - Automated Node PoC suite verified cooldown blocking after 5 failures, rejection of weak signup passwords, and clean local-data preservation on idle lock.

### 4. Automatic Rolling Backups Before Import
#### Summary
| Field | Value |
|---|---|
| Issue Type | Lack of Automatic Recovery Snapshots |
| Impact | Medium |
| Affected File | `js/storage.js`, `js/ui-helpers.js` |
| Test Scenario | Saving >5 rolling snapshots (`AUTO_BACKUP_LIMIT = 5`), automatic capture before import, and restoring latest snapshot |

#### How It Was Fixed
`maybeSaveAutoBackup` stores up to 5 rolling snapshots under `installmentAutoBackups:${uid}`, dropping oldest entries safely if quota is reached, and Settings exposes one-click download and restore with confirmation and validation (`validateImportedPersons`).

#### Conclusion
**Fix Verified** - Rolling snapshots cap cleanly at 5 and restore validated account data without mutating active state until confirmed.
