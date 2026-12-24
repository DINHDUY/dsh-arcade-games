# Developer tasks for dsh-arcade-games.
#
#   make            # show the help
#   make sync       # mirror plugin browser halves into docs/
#   make serve      # serve the static site locally
#   make vendor     # rebuild the vendored Cordis bundle
#   make check      # CI-style verification (sync mirrors + diff)

DOCS  := docs
PORT  ?= 8080

.DEFAULT_GOAL := help
.PHONY: help sync check vendor serve clean

help: ## Show this help
	@grep -E '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) \
		| awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-8s\033[0m %s\n", $$1, $$2}'

sync: ## Mirror every plugin's browser half into docs/plugins/ (git-ignored)
	node docs/sync.mjs

check: ## Verify the docs mirrors match the plugin sources byte-for-byte
	node docs/sync.mjs --check

vendor: ## Rebuild the vendored Cordis bundle in docs/vendor/
	node docs/build-vendor.mjs

serve: ## Serve docs/ locally (PORT=8080 by default)
	@echo "Serving $(DOCS)/ at http://127.0.0.1:$(PORT)/"
	python3 -m http.server $(PORT) --directory $(DOCS)

clean: ## Remove the generated docs/plugins/ mirror
	rm -rf $(DOCS)/plugins