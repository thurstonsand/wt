package shell

import (
	"strings"
	"testing"
)

func TestZshWrapperEnablesSubstringMatching(t *testing.T) {
	zsh := ZshWrapper()
	if !strings.Contains(zsh, "matcher 'l:|=* r:|=*'") {
		t.Error("zsh wrapper should enable substring completion matching")
	}

	if strings.Contains(BashWrapper(), "matcher") {
		t.Error("bash wrapper should not contain zsh matcher style (unsupported in bash)")
	}
}
