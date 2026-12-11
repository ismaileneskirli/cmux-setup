# Source in place of the existing NVM initialization in ~/.zprofile.
typeset -U fpath

export NVM_DIR="$HOME/.nvm"
# In cmux, a resolved Node installation can be reused before the first prompt.
if [[ -r "$NVM_DIR/nvm.sh" ]]; then
  if [[ -n ${CMUX_WORKSPACE_ID:-} && ${NVM_SYMLINK_CURRENT:-} != true && -z ${PREFIX:-}${NPM_CONFIG_PREFIX:-}${npm_config_prefix:-} ]]; then
    source "$NVM_DIR/nvm.sh" --no-use
    () {
      local node_bin="${commands[node]:-}" default_version
      if [[ "$node_bin" == "$NVM_DIR"/versions/node/*/bin/node ]]; then
        node_bin="${node_bin:h}"
      elif [[ -r "$NVM_DIR/alias/default" ]]; then
        default_version=$(<"$NVM_DIR/alias/default")
        node_bin="$NVM_DIR/versions/node/v${default_version#v}/bin"
      fi
      if [[ "$node_bin" == "$NVM_DIR"/versions/node/v<->.<->.<->/bin && -x "$node_bin/node" ]]; then
        export PATH="$(nvm_change_path "$PATH" /bin "${node_bin:h}")"
        export NVM_BIN="$node_bin" NVM_INC="${node_bin:h}/include/node"
        if [[ -n ${MANPATH:-} ]]; then
          export MANPATH="$(nvm_change_path "$MANPATH" /share/man "${node_bin:h}")"
        else
          export MANPATH="${node_bin:h}/share/man:"
        fi
      else
        nvm_auto use
      fi
    }
  else
    source "$NVM_DIR/nvm.sh"
  fi
fi
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion
