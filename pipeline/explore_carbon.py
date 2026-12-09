import requests

day_start = "2025-01-24T00:00Z"
day_end = "2025-01-25T00:00Z"
url = f"https://api.carbonintensity.org.uk/regional/intensity/{day_start}/{day_end}"

resp = requests.get(url, headers={"Accept": "application/json"}, timeout=30)
resp.raise_for_status()
periods = resp.json()["data"]

print("half-hours returned:", len(periods))

first = periods[0]
print("first period:", first["from"], "->", first["to"])
print()

for region in first["regions"]:
    print(region["regionid"], region["shortname"], region["intensity"]["forecast"])

print()
print("mix for", first["regions"][0]["shortname"])
print(first["regions"][0]["generationmix"])