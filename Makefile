.PHONY: setup run demo run-all build-frontend seed simulate test check rebuild-summaries create-device show-keys firmware-config
setup run demo run-all build-frontend seed simulate test check rebuild-summaries create-device show-keys firmware-config:
	python tasks.py $@
