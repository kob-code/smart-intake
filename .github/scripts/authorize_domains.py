# מוסיף דומיינים לרשימת "Authorized domains" של Firebase Auth, בלי למחוק את הקיימים.
import json, os, sys, urllib.request
P = "smart-intake-cfe72"
WANT = ["leni-anglit.web.app", "leni-anglit.firebaseapp.com"]
tok = os.environ["TOKEN"]
url = f"https://identitytoolkit.googleapis.com/admin/v2/projects/{P}/config"
H = {"Authorization": f"Bearer {tok}", "X-Goog-User-Project": P, "Content-Type": "application/json"}
def call(req):
    try:
        return json.load(urllib.request.urlopen(req))
    except urllib.error.HTTPError as e:
        print("HTTP", e.code, e.read().decode()[:600]); sys.exit(1)
import urllib.error
cur = call(urllib.request.Request(url, headers=H))
doms = cur.get("authorizedDomains")
if not doms:
    print("no authorizedDomains in response, not touching:", list(cur)[:10]); sys.exit(1)
print("before:", doms)
add = [d for d in WANT if d not in doms]
if not add:
    print("already authorized"); sys.exit(0)
body = json.dumps({"authorizedDomains": doms + add}).encode()
req = urllib.request.Request(url + "?updateMask=authorizedDomains", data=body, headers=H, method="PATCH")
out = call(req)
print("after:", out.get("authorizedDomains"))
