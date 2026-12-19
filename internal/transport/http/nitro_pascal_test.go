package httptransport

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
)

func TestNitroPascalTemplateRendersStandaloneRetroPage(t *testing.T) {
	renderer, err := NewRenderer(filepath.Join("..", "..", "..", "web", "templates"))
	if err != nil {
		t.Fatal(err)
	}
	recorder := httptest.NewRecorder()
	if err := renderer.Render(recorder, "nitro_pascal", nil); err != nil {
		t.Fatalf("render Nitro Pascal: %v", err)
	}
	if recorder.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", recorder.Code)
	}
	for _, expected := range []string{
		`<h1>Nitro Pascal</h1>`,
		`/static/css/pages/nitro-pascal.css`,
		`OlaNitro;`,
		`<textarea id="editor"`,
		`/static/js/nitro-pascal.js`,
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

func TestNitroPascalCommand(t *testing.T) {
	handler := newTestRouter(t)
	for _, path := range []string{"/turbo", "/turbo/"} {
		recorder := httptest.NewRecorder()
		handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, path, nil))
		if !strings.Contains(recorder.Header().Get("Content-Security-Policy"), "worker-src 'self' blob:") {
			t.Errorf("%s blocks the isolated execution worker", path)
		}
		if recorder.Code != http.StatusOK || !strings.Contains(recorder.Body.String(), `<textarea id="editor"`) {
			t.Errorf("%s did not open Nitro Pascal", path)
		}
	}
}

func TestNitroPascalHasNoNamedRoute(t *testing.T) {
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
