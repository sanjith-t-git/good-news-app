"""Country code tables.

GDELT reports locations with FIPS 10-4 country codes; the app stores ISO 3166-1 alpha-2.
Generated from GeoNames countryInfo.txt (https://www.geonames.org/, CC BY 4.0).
Regions follow the app's world_region enum: the Middle East list is set by hand, Mexico,
Central America and the Caribbean count as Latin America.
"""

# FIPS 10-4 -> ISO 3166-1 alpha-2
FIPS_TO_ISO: dict[str, str] = {
    "AA": "AW",  # Aruba
    "AC": "AG",  # Antigua and Barbuda
    "AE": "AE",  # United Arab Emirates
    "AF": "AF",  # Afghanistan
    "AG": "DZ",  # Algeria
    "AJ": "AZ",  # Azerbaijan
    "AL": "AL",  # Albania
    "AM": "AM",  # Armenia
    "AN": "AD",  # Andorra
    "AO": "AO",  # Angola
    "AQ": "AS",  # American Samoa
    "AR": "AR",  # Argentina
    "AS": "AU",  # Australia
    "AU": "AT",  # Austria
    "AV": "AI",  # Anguilla
    "AY": "AQ",  # Antarctica
    "BA": "BH",  # Bahrain
    "BB": "BB",  # Barbados
    "BC": "BW",  # Botswana
    "BD": "BM",  # Bermuda
    "BE": "BE",  # Belgium
    "BF": "BS",  # Bahamas
    "BG": "BD",  # Bangladesh
    "BH": "BZ",  # Belize
    "BK": "BA",  # Bosnia and Herzegovina
    "BL": "BO",  # Bolivia
    "BM": "MM",  # Myanmar
    "BN": "BJ",  # Benin
    "BO": "BY",  # Belarus
    "BP": "SB",  # Solomon Islands
    "BR": "BR",  # Brazil
    "BT": "BT",  # Bhutan
    "BU": "BG",  # Bulgaria
    "BV": "BV",  # Bouvet Island
    "BX": "BN",  # Brunei
    "BY": "BI",  # Burundi
    "CA": "CA",  # Canada
    "CB": "KH",  # Cambodia
    "CD": "TD",  # Chad
    "CE": "LK",  # Sri Lanka
    "CF": "CG",  # Republic of the Congo
    "CG": "CD",  # Democratic Republic of the Congo
    "CH": "CN",  # China
    "CI": "CL",  # Chile
    "CJ": "KY",  # Cayman Islands
    "CK": "CC",  # Cocos Islands
    "CM": "CM",  # Cameroon
    "CN": "KM",  # Comoros
    "CO": "CO",  # Colombia
    "CQ": "MP",  # Northern Mariana Islands
    "CS": "CR",  # Costa Rica
    "CT": "CF",  # Central African Republic
    "CU": "CU",  # Cuba
    "CV": "CV",  # Cabo Verde
    "CW": "CK",  # Cook Islands
    "CY": "CY",  # Cyprus
    "DA": "DK",  # Denmark
    "DJ": "DJ",  # Djibouti
    "DO": "DM",  # Dominica
    "DR": "DO",  # Dominican Republic
    "EC": "EC",  # Ecuador
    "EG": "EG",  # Egypt
    "EI": "IE",  # Ireland
    "EK": "GQ",  # Equatorial Guinea
    "EN": "EE",  # Estonia
    "ER": "ER",  # Eritrea
    "ES": "SV",  # El Salvador
    "ET": "ET",  # Ethiopia
    "EZ": "CZ",  # Czechia
    "FG": "GF",  # French Guiana
    "FI": "FI",  # Finland
    "FJ": "FJ",  # Fiji
    "FK": "FK",  # Falkland Islands
    "FM": "FM",  # Micronesia
    "FO": "FO",  # Faroe Islands
    "FP": "PF",  # French Polynesia
    "FR": "FR",  # France
    "FS": "TF",  # French Southern Territories
    "GA": "GM",  # Gambia
    "GB": "GA",  # Gabon
    "GG": "GE",  # Georgia
    "GH": "GH",  # Ghana
    "GI": "GI",  # Gibraltar
    "GJ": "GD",  # Grenada
    "GK": "GG",  # Guernsey
    "GL": "GL",  # Greenland
    "GM": "DE",  # Germany
    "GP": "GP",  # Guadeloupe
    "GQ": "GU",  # Guam
    "GR": "GR",  # Greece
    "GT": "GT",  # Guatemala
    "GV": "GN",  # Guinea
    "GY": "GY",  # Guyana
    "HA": "HT",  # Haiti
    "HK": "HK",  # Hong Kong
    "HM": "HM",  # Heard Island and McDonald Islands
    "HO": "HN",  # Honduras
    "HR": "HR",  # Croatia
    "HU": "HU",  # Hungary
    "IC": "IS",  # Iceland
    "ID": "ID",  # Indonesia
    "IM": "IM",  # Isle of Man
    "IN": "IN",  # India
    "IO": "IO",  # British Indian Ocean Territory
    "IR": "IR",  # Iran
    "IS": "IL",  # Israel
    "IT": "IT",  # Italy
    "IV": "CI",  # Ivory Coast
    "IZ": "IQ",  # Iraq
    "JA": "JP",  # Japan
    "JE": "JE",  # Jersey
    "JM": "JM",  # Jamaica
    "JO": "JO",  # Jordan
    "KE": "KE",  # Kenya
    "KG": "KG",  # Kyrgyzstan
    "KN": "KP",  # North Korea
    "KR": "KI",  # Kiribati
    "KS": "KR",  # South Korea
    "KT": "CX",  # Christmas Island
    "KU": "KW",  # Kuwait
    "KV": "XK",  # Kosovo
    "KZ": "KZ",  # Kazakhstan
    "LA": "LA",  # Laos
    "LE": "LB",  # Lebanon
    "LG": "LV",  # Latvia
    "LH": "LT",  # Lithuania
    "LI": "LR",  # Liberia
    "LO": "SK",  # Slovakia
    "LS": "LI",  # Liechtenstein
    "LT": "LS",  # Lesotho
    "LU": "LU",  # Luxembourg
    "LY": "LY",  # Libya
    "MA": "MG",  # Madagascar
    "MB": "MQ",  # Martinique
    "MC": "MO",  # Macao
    "MD": "MD",  # Moldova
    "MF": "YT",  # Mayotte
    "MG": "MN",  # Mongolia
    "MH": "MS",  # Montserrat
    "MI": "MW",  # Malawi
    "MJ": "ME",  # Montenegro
    "MK": "MK",  # North Macedonia
    "ML": "ML",  # Mali
    "MN": "MC",  # Monaco
    "MO": "MA",  # Morocco
    "MP": "MU",  # Mauritius
    "MR": "MR",  # Mauritania
    "MT": "MT",  # Malta
    "MU": "OM",  # Oman
    "MV": "MV",  # Maldives
    "MX": "MX",  # Mexico
    "MY": "MY",  # Malaysia
    "MZ": "MZ",  # Mozambique
    "NC": "NC",  # New Caledonia
    "NE": "NU",  # Niue
    "NF": "NF",  # Norfolk Island
    "NG": "NE",  # Niger
    "NH": "VU",  # Vanuatu
    "NI": "NG",  # Nigeria
    "NL": "NL",  # The Netherlands
    "NN": "SX",  # Sint Maarten
    "NO": "NO",  # Norway
    "NP": "NP",  # Nepal
    "NR": "NR",  # Nauru
    "NS": "SR",  # Suriname
    "NT": "AN",  # Netherlands Antilles
    "NU": "NI",  # Nicaragua
    "NZ": "NZ",  # New Zealand
    "OD": "SS",  # South Sudan
    "PA": "PY",  # Paraguay
    "PC": "PN",  # Pitcairn
    "PE": "PE",  # Peru
    "PK": "PK",  # Pakistan
    "PL": "PL",  # Poland
    "PM": "PA",  # Panama
    "PO": "PT",  # Portugal
    "PP": "PG",  # Papua New Guinea
    "PS": "PW",  # Palau
    "PU": "GW",  # Guinea-Bissau
    "QA": "QA",  # Qatar
    "RE": "RE",  # Reunion
    "RI": "RS",  # Serbia
    "RM": "MH",  # Marshall Islands
    "RN": "MF",  # Saint Martin
    "RO": "RO",  # Romania
    "RP": "PH",  # Philippines
    "RQ": "PR",  # Puerto Rico
    "RS": "RU",  # Russia
    "RW": "RW",  # Rwanda
    "SA": "SA",  # Saudi Arabia
    "SB": "PM",  # Saint Pierre and Miquelon
    "SC": "KN",  # Saint Kitts and Nevis
    "SE": "SC",  # Seychelles
    "SF": "ZA",  # South Africa
    "SG": "SN",  # Senegal
    "SH": "SH",  # Saint Helena
    "SI": "SI",  # Slovenia
    "SL": "SL",  # Sierra Leone
    "SM": "SM",  # San Marino
    "SN": "SG",  # Singapore
    "SO": "SO",  # Somalia
    "SP": "ES",  # Spain
    "ST": "LC",  # Saint Lucia
    "SU": "SD",  # Sudan
    "SV": "SJ",  # Svalbard and Jan Mayen
    "SW": "SE",  # Sweden
    "SX": "GS",  # South Georgia and the South Sandwich Islands
    "SY": "SY",  # Syria
    "SZ": "CH",  # Switzerland
    "TB": "BL",  # Saint Barthelemy
    "TD": "TT",  # Trinidad and Tobago
    "TH": "TH",  # Thailand
    "TI": "TJ",  # Tajikistan
    "TK": "TC",  # Turks and Caicos Islands
    "TL": "TK",  # Tokelau
    "TN": "TO",  # Tonga
    "TO": "TG",  # Togo
    "TP": "ST",  # Sao Tome and Principe
    "TS": "TN",  # Tunisia
    "TT": "TL",  # Timor Leste
    "TU": "TR",  # Turkey
    "TV": "TV",  # Tuvalu
    "TW": "TW",  # Taiwan
    "TX": "TM",  # Turkmenistan
    "TZ": "TZ",  # Tanzania
    "UC": "CW",  # Curacao
    "UG": "UG",  # Uganda
    "UK": "GB",  # United Kingdom
    "UP": "UA",  # Ukraine
    "US": "US",  # United States
    "UV": "BF",  # Burkina Faso
    "UY": "UY",  # Uruguay
    "UZ": "UZ",  # Uzbekistan
    "VC": "VC",  # Saint Vincent and the Grenadines
    "VE": "VE",  # Venezuela
    "VI": "VG",  # British Virgin Islands
    "VM": "VN",  # Vietnam
    "VQ": "VI",  # U.S. Virgin Islands
    "VT": "VA",  # Vatican
    "WA": "NA",  # Namibia
    "WE": "PS",  # Palestinian Territory
    "WF": "WF",  # Wallis and Futuna
    "WI": "EH",  # Western Sahara
    "WS": "WS",  # Samoa
    "WZ": "SZ",  # Eswatini
    "YI": "CS",  # Serbia and Montenegro
    "YM": "YE",  # Yemen
    "ZA": "ZM",  # Zambia
    "ZI": "ZW",  # Zimbabwe
}

# ISO 3166-1 alpha-2 -> English name
ISO_NAMES: dict[str, str] = {
    "AD": "Andorra",
    "AE": "United Arab Emirates",
    "AF": "Afghanistan",
    "AG": "Antigua and Barbuda",
    "AI": "Anguilla",
    "AL": "Albania",
    "AM": "Armenia",
    "AN": "Netherlands Antilles",
    "AO": "Angola",
    "AQ": "Antarctica",
    "AR": "Argentina",
    "AS": "American Samoa",
    "AT": "Austria",
    "AU": "Australia",
    "AW": "Aruba",
    "AX": "Aland Islands",
    "AZ": "Azerbaijan",
    "BA": "Bosnia and Herzegovina",
    "BB": "Barbados",
    "BD": "Bangladesh",
    "BE": "Belgium",
    "BF": "Burkina Faso",
    "BG": "Bulgaria",
    "BH": "Bahrain",
    "BI": "Burundi",
    "BJ": "Benin",
    "BL": "Saint Barthelemy",
    "BM": "Bermuda",
    "BN": "Brunei",
    "BO": "Bolivia",
    "BQ": "Bonaire, Saint Eustatius and Saba",
    "BR": "Brazil",
    "BS": "Bahamas",
    "BT": "Bhutan",
    "BV": "Bouvet Island",
    "BW": "Botswana",
    "BY": "Belarus",
    "BZ": "Belize",
    "CA": "Canada",
    "CC": "Cocos Islands",
    "CD": "Democratic Republic of the Congo",
    "CF": "Central African Republic",
    "CG": "Republic of the Congo",
    "CH": "Switzerland",
    "CI": "Ivory Coast",
    "CK": "Cook Islands",
    "CL": "Chile",
    "CM": "Cameroon",
    "CN": "China",
    "CO": "Colombia",
    "CR": "Costa Rica",
    "CS": "Serbia and Montenegro",
    "CU": "Cuba",
    "CV": "Cabo Verde",
    "CW": "Curacao",
    "CX": "Christmas Island",
    "CY": "Cyprus",
    "CZ": "Czechia",
    "DE": "Germany",
    "DJ": "Djibouti",
    "DK": "Denmark",
    "DM": "Dominica",
    "DO": "Dominican Republic",
    "DZ": "Algeria",
    "EC": "Ecuador",
    "EE": "Estonia",
    "EG": "Egypt",
    "EH": "Western Sahara",
    "ER": "Eritrea",
    "ES": "Spain",
    "ET": "Ethiopia",
    "FI": "Finland",
    "FJ": "Fiji",
    "FK": "Falkland Islands",
    "FM": "Micronesia",
    "FO": "Faroe Islands",
    "FR": "France",
    "GA": "Gabon",
    "GB": "United Kingdom",
    "GD": "Grenada",
    "GE": "Georgia",
    "GF": "French Guiana",
    "GG": "Guernsey",
    "GH": "Ghana",
    "GI": "Gibraltar",
    "GL": "Greenland",
    "GM": "Gambia",
    "GN": "Guinea",
    "GP": "Guadeloupe",
    "GQ": "Equatorial Guinea",
    "GR": "Greece",
    "GS": "South Georgia and the South Sandwich Islands",
    "GT": "Guatemala",
    "GU": "Guam",
    "GW": "Guinea-Bissau",
    "GY": "Guyana",
    "HK": "Hong Kong",
    "HM": "Heard Island and McDonald Islands",
    "HN": "Honduras",
    "HR": "Croatia",
    "HT": "Haiti",
    "HU": "Hungary",
    "ID": "Indonesia",
    "IE": "Ireland",
    "IL": "Israel",
    "IM": "Isle of Man",
    "IN": "India",
    "IO": "British Indian Ocean Territory",
    "IQ": "Iraq",
    "IR": "Iran",
    "IS": "Iceland",
    "IT": "Italy",
    "JE": "Jersey",
    "JM": "Jamaica",
    "JO": "Jordan",
    "JP": "Japan",
    "KE": "Kenya",
    "KG": "Kyrgyzstan",
    "KH": "Cambodia",
    "KI": "Kiribati",
    "KM": "Comoros",
    "KN": "Saint Kitts and Nevis",
    "KP": "North Korea",
    "KR": "South Korea",
    "KW": "Kuwait",
    "KY": "Cayman Islands",
    "KZ": "Kazakhstan",
    "LA": "Laos",
    "LB": "Lebanon",
    "LC": "Saint Lucia",
    "LI": "Liechtenstein",
    "LK": "Sri Lanka",
    "LR": "Liberia",
    "LS": "Lesotho",
    "LT": "Lithuania",
    "LU": "Luxembourg",
    "LV": "Latvia",
    "LY": "Libya",
    "MA": "Morocco",
    "MC": "Monaco",
    "MD": "Moldova",
    "ME": "Montenegro",
    "MF": "Saint Martin",
    "MG": "Madagascar",
    "MH": "Marshall Islands",
    "MK": "North Macedonia",
    "ML": "Mali",
    "MM": "Myanmar",
    "MN": "Mongolia",
    "MO": "Macao",
    "MP": "Northern Mariana Islands",
    "MQ": "Martinique",
    "MR": "Mauritania",
    "MS": "Montserrat",
    "MT": "Malta",
    "MU": "Mauritius",
    "MV": "Maldives",
    "MW": "Malawi",
    "MX": "Mexico",
    "MY": "Malaysia",
    "MZ": "Mozambique",
    "NA": "Namibia",
    "NC": "New Caledonia",
    "NE": "Niger",
    "NF": "Norfolk Island",
    "NG": "Nigeria",
    "NI": "Nicaragua",
    "NL": "The Netherlands",
    "NO": "Norway",
    "NP": "Nepal",
    "NR": "Nauru",
    "NU": "Niue",
    "NZ": "New Zealand",
    "OM": "Oman",
    "PA": "Panama",
    "PE": "Peru",
    "PF": "French Polynesia",
    "PG": "Papua New Guinea",
    "PH": "Philippines",
    "PK": "Pakistan",
    "PL": "Poland",
    "PM": "Saint Pierre and Miquelon",
    "PN": "Pitcairn",
    "PR": "Puerto Rico",
    "PS": "Palestinian Territory",
    "PT": "Portugal",
    "PW": "Palau",
    "PY": "Paraguay",
    "QA": "Qatar",
    "RE": "Reunion",
    "RO": "Romania",
    "RS": "Serbia",
    "RU": "Russia",
    "RW": "Rwanda",
    "SA": "Saudi Arabia",
    "SB": "Solomon Islands",
    "SC": "Seychelles",
    "SD": "Sudan",
    "SE": "Sweden",
    "SG": "Singapore",
    "SH": "Saint Helena",
    "SI": "Slovenia",
    "SJ": "Svalbard and Jan Mayen",
    "SK": "Slovakia",
    "SL": "Sierra Leone",
    "SM": "San Marino",
    "SN": "Senegal",
    "SO": "Somalia",
    "SR": "Suriname",
    "SS": "South Sudan",
    "ST": "Sao Tome and Principe",
    "SV": "El Salvador",
    "SX": "Sint Maarten",
    "SY": "Syria",
    "SZ": "Eswatini",
    "TC": "Turks and Caicos Islands",
    "TD": "Chad",
    "TF": "French Southern Territories",
    "TG": "Togo",
    "TH": "Thailand",
    "TJ": "Tajikistan",
    "TK": "Tokelau",
    "TL": "Timor Leste",
    "TM": "Turkmenistan",
    "TN": "Tunisia",
    "TO": "Tonga",
    "TR": "Turkey",
    "TT": "Trinidad and Tobago",
    "TV": "Tuvalu",
    "TW": "Taiwan",
    "TZ": "Tanzania",
    "UA": "Ukraine",
    "UG": "Uganda",
    "UM": "United States Minor Outlying Islands",
    "US": "United States",
    "UY": "Uruguay",
    "UZ": "Uzbekistan",
    "VA": "Vatican",
    "VC": "Saint Vincent and the Grenadines",
    "VE": "Venezuela",
    "VG": "British Virgin Islands",
    "VI": "U.S. Virgin Islands",
    "VN": "Vietnam",
    "VU": "Vanuatu",
    "WF": "Wallis and Futuna",
    "WS": "Samoa",
    "XK": "Kosovo",
    "YE": "Yemen",
    "YT": "Mayotte",
    "ZA": "South Africa",
    "ZM": "Zambia",
    "ZW": "Zimbabwe",
}

# ISO 3166-1 alpha-2 -> world_region
ISO_REGION: dict[str, str] = {
    "AD": "europe",
    "AE": "middle_east",
    "AF": "asia",
    "AG": "latin_america_caribbean",
    "AI": "latin_america_caribbean",
    "AL": "europe",
    "AM": "asia",
    "AN": "latin_america_caribbean",
    "AO": "africa",
    "AR": "latin_america_caribbean",
    "AS": "oceania",
    "AT": "europe",
    "AU": "oceania",
    "AW": "latin_america_caribbean",
    "AX": "europe",
    "AZ": "asia",
    "BA": "europe",
    "BB": "latin_america_caribbean",
    "BD": "asia",
    "BE": "europe",
    "BF": "africa",
    "BG": "europe",
    "BH": "middle_east",
    "BI": "africa",
    "BJ": "africa",
    "BL": "latin_america_caribbean",
    "BM": "north_america",
    "BN": "asia",
    "BO": "latin_america_caribbean",
    "BQ": "latin_america_caribbean",
    "BR": "latin_america_caribbean",
    "BS": "latin_america_caribbean",
    "BT": "asia",
    "BW": "africa",
    "BY": "europe",
    "BZ": "latin_america_caribbean",
    "CA": "north_america",
    "CC": "asia",
    "CD": "africa",
    "CF": "africa",
    "CG": "africa",
    "CH": "europe",
    "CI": "africa",
    "CK": "oceania",
    "CL": "latin_america_caribbean",
    "CM": "africa",
    "CN": "asia",
    "CO": "latin_america_caribbean",
    "CR": "latin_america_caribbean",
    "CS": "europe",
    "CU": "latin_america_caribbean",
    "CV": "africa",
    "CW": "latin_america_caribbean",
    "CX": "oceania",
    "CY": "middle_east",
    "CZ": "europe",
    "DE": "europe",
    "DJ": "africa",
    "DK": "europe",
    "DM": "latin_america_caribbean",
    "DO": "latin_america_caribbean",
    "DZ": "africa",
    "EC": "latin_america_caribbean",
    "EE": "europe",
    "EG": "middle_east",
    "EH": "africa",
    "ER": "africa",
    "ES": "europe",
    "ET": "africa",
    "FI": "europe",
    "FJ": "oceania",
    "FK": "latin_america_caribbean",
    "FM": "oceania",
    "FO": "europe",
    "FR": "europe",
    "GA": "africa",
    "GB": "europe",
    "GD": "latin_america_caribbean",
    "GE": "asia",
    "GF": "latin_america_caribbean",
    "GG": "europe",
    "GH": "africa",
    "GI": "europe",
    "GL": "north_america",
    "GM": "africa",
    "GN": "africa",
    "GP": "latin_america_caribbean",
    "GQ": "africa",
    "GR": "europe",
    "GT": "latin_america_caribbean",
    "GU": "oceania",
    "GW": "africa",
    "GY": "latin_america_caribbean",
    "HK": "asia",
    "HN": "latin_america_caribbean",
    "HR": "europe",
    "HT": "latin_america_caribbean",
    "HU": "europe",
    "ID": "asia",
    "IE": "europe",
    "IL": "middle_east",
    "IM": "europe",
    "IN": "asia",
    "IO": "asia",
    "IQ": "middle_east",
    "IR": "middle_east",
    "IS": "europe",
    "IT": "europe",
    "JE": "europe",
    "JM": "latin_america_caribbean",
    "JO": "middle_east",
    "JP": "asia",
    "KE": "africa",
    "KG": "asia",
    "KH": "asia",
    "KI": "oceania",
    "KM": "africa",
    "KN": "latin_america_caribbean",
    "KP": "asia",
    "KR": "asia",
    "KW": "middle_east",
    "KY": "latin_america_caribbean",
    "KZ": "asia",
    "LA": "asia",
    "LB": "middle_east",
    "LC": "latin_america_caribbean",
    "LI": "europe",
    "LK": "asia",
    "LR": "africa",
    "LS": "africa",
    "LT": "europe",
    "LU": "europe",
    "LV": "europe",
    "LY": "africa",
    "MA": "africa",
    "MC": "europe",
    "MD": "europe",
    "ME": "europe",
    "MF": "latin_america_caribbean",
    "MG": "africa",
    "MH": "oceania",
    "MK": "europe",
    "ML": "africa",
    "MM": "asia",
    "MN": "asia",
    "MO": "asia",
    "MP": "oceania",
    "MQ": "latin_america_caribbean",
    "MR": "africa",
    "MS": "latin_america_caribbean",
    "MT": "europe",
    "MU": "africa",
    "MV": "asia",
    "MW": "africa",
    "MX": "latin_america_caribbean",
    "MY": "asia",
    "MZ": "africa",
    "NA": "africa",
    "NC": "oceania",
    "NE": "africa",
    "NF": "oceania",
    "NG": "africa",
    "NI": "latin_america_caribbean",
    "NL": "europe",
    "NO": "europe",
    "NP": "asia",
    "NR": "oceania",
    "NU": "oceania",
    "NZ": "oceania",
    "OM": "middle_east",
    "PA": "latin_america_caribbean",
    "PE": "latin_america_caribbean",
    "PF": "oceania",
    "PG": "oceania",
    "PH": "asia",
    "PK": "asia",
    "PL": "europe",
    "PM": "north_america",
    "PN": "oceania",
    "PR": "latin_america_caribbean",
    "PS": "middle_east",
    "PT": "europe",
    "PW": "oceania",
    "PY": "latin_america_caribbean",
    "QA": "middle_east",
    "RE": "africa",
    "RO": "europe",
    "RS": "europe",
    "RU": "europe",
    "RW": "africa",
    "SA": "middle_east",
    "SB": "oceania",
    "SC": "africa",
    "SD": "africa",
    "SE": "europe",
    "SG": "asia",
    "SH": "africa",
    "SI": "europe",
    "SJ": "europe",
    "SK": "europe",
    "SL": "africa",
    "SM": "europe",
    "SN": "africa",
    "SO": "africa",
    "SR": "latin_america_caribbean",
    "SS": "africa",
    "ST": "africa",
    "SV": "latin_america_caribbean",
    "SX": "latin_america_caribbean",
    "SY": "middle_east",
    "SZ": "africa",
    "TC": "latin_america_caribbean",
    "TD": "africa",
    "TG": "africa",
    "TH": "asia",
    "TJ": "asia",
    "TK": "oceania",
    "TL": "oceania",
    "TM": "asia",
    "TN": "africa",
    "TO": "oceania",
    "TR": "middle_east",
    "TT": "latin_america_caribbean",
    "TV": "oceania",
    "TW": "asia",
    "TZ": "africa",
    "UA": "europe",
    "UG": "africa",
    "UM": "oceania",
    "US": "north_america",
    "UY": "latin_america_caribbean",
    "UZ": "asia",
    "VA": "europe",
    "VC": "latin_america_caribbean",
    "VE": "latin_america_caribbean",
    "VG": "latin_america_caribbean",
    "VI": "latin_america_caribbean",
    "VN": "asia",
    "VU": "oceania",
    "WF": "oceania",
    "WS": "oceania",
    "XK": "europe",
    "YE": "middle_east",
    "YT": "africa",
    "ZA": "africa",
    "ZM": "africa",
    "ZW": "africa",
}
