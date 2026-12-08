package httptransport

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestNitroPascalTemplateRendersStandaloneRetroPage(t *testing.T) {
	renderer, err := NewRenderer(filepath.Join("..", "..", "..", "web", "templates"))
	if err != nil {
		t.Fatal(err)
	}
	data := newHomePageData(time.Date(2026, time.December, 6, 0, 0, 0, 0, time.UTC), "")
	data.Title = "Nitro Pascal"
	data.Description = "Exemplos e experimentos em Pascal."
	recorder := httptest.NewRecorder()
	if err := renderer.Render(recorder, "nitro_pascal", data); err != nil {
		t.Fatalf("render Nitro Pascal: %v", err)
	}
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", recorder.Code)
	}
	for _, expected := range []string{
		`<h1 id="nitro-pascal-title">Nitro Pascal</h1>`,
		`/static/css/pages/nitro-pascal.css`,
		`OlaNitro;`,
		`STATUS: EM CONSTRUÇÃO`,
		`class="dos-menu"`,
		`<footer`,
	} {
		if !strings.Contains(recorder.Body.String(), expected) {
			t.Errorf("rendered page missing %q", expected)
		}
	}
	for _, unwanted := range []string{"/static/css/main.css", "/static/js/theme.js", `class="site-brand"`, `class="site-footer"`} {
		if strings.Contains(recorder.Body.String(), unwanted) {
			t.Errorf("standalone page includes shared blog styling: %q", unwanted)
		}
	}
}

func TestNitroPascalHasNoPublicRoute(t *testing.T) {
	handler := newTestRouter(t)
	for _, path := range []string{"/nitro-pascal", "/nitro-pascal/", "/nitro_pascal", "/nitro_pascal/"} {
		t.Run(path, func(t *testing.T) {
			recorder := httptest.NewRecorder()
			handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
			if recorder.Code != http.StatusNotFound {
				t.Fatalf("status = %d, want 404 for unpublished page", recorder.Code)
			}
		})
	}
}
