{{- define "game-be.nodeSelector" -}}
{{- with .Values.nodeSelector }}
nodeSelector:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- end }}

{{- define "game-be.storageClass" -}}
{{- if .Values.persistence.storageClass }}
storageClassName: {{ .Values.persistence.storageClass | quote }}
{{- end }}
{{- end }}

{{- define "game-be.requireSecret" -}}
{{- $name := index . 0 -}}
{{- $value := index . 1 -}}
{{- if or (not $value) (eq $value "hero") (eq $value "jwtsecret@123") (eq $value "bet-herox-internal") -}}
{{- fail (printf "%s must be set in values.local.yaml and must not be a lab default" $name) -}}
{{- end -}}
{{- end -}}
