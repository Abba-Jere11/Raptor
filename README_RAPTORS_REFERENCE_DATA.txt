RAPTORS AUTO GROUP — REFERENCE DATA BUNDLE

Files:
- raptors_countries_ports_catalogue.csv: all 249 ISO-listed countries/territories; 521 curated known-port rows. Countries with no known seaport in this starter list are included with a blank port entry.
- raptors_vehicle_make_model_catalogue.csv: all 6,040 car model records from VehiclesDB 2026.12.0, with make/model names, aliases, body types, country/region evidence and lifecycle/year metadata.
- raptors_vehicle_versions_trims_examples.csv: common version/badge/trim examples for selected models. These are suggestions, not exhaustive universal trim data.
- RAPTORS_CURSOR_MASTER_PROMPT.md: complete implementation prompt for Cursor.

Important:
1. Port list is a practical curated starter catalogue, not a complete authoritative list of every harbour or proof of vehicle/RoRo handling. Validate operational suitability before relying on a port for logistics.
2. VehiclesDB car dataset is CC-BY-4.0. Required visible credit: “Vehicle data by VehiclesDB” linking to https://vehiclesdb.com. Preserve upstream attribution notices.
3. Vehicle model catalogue is not a comprehensive global trim/badge catalogue. Versions and trims vary by model year and market; manual “Others” entry must remain available at every level.
4. The VehiclesDB CSV has 320 unique make slugs but 321 distinct displayed make labels due to Auto Union / Auto-Union. Cursor must reconcile carefully and preserve aliases.
