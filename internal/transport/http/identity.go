package httptransport

import (
	"encoding/json"
	"html/template"
)

// sitePerson describes only identity and profiles already published on the site.
func sitePerson() map[string]any {
	return map[string]any{
		"@type":       "Person",
		"@id":         publicSiteURL + "/about/#person",
		"name":        "Guilherme Portella",
		"url":         publicSiteURL + "/about/",
		"description": "Desenvolvedor back-end com foco em interfaces, APIs e sistemas web.",
		"image":       "https://avatars.githubusercontent.com/u/59876059?v=4",
		"sameAs": []string{
			"https://github.com/guilhermeportella",
			"https://www.linkedin.com/in/myprofileguilhermeportella/",
		},
	}
}

func profileJSONLD() template.JS {
	data := map[string]any{
		"@context":   "https://schema.org",
		"@type":      "ProfilePage",
		"@id":        publicSiteURL + "/about/#profile",
		"url":        publicSiteURL + "/about/",
		"name":       "Sobre | Guilherme Portella",
		"inLanguage": "pt-BR",
		"mainEntity": sitePerson(),
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return ""
	}
	return template.JS(raw) // #nosec G203 -- encoding/json escapes HTML-significant bytes.
}
