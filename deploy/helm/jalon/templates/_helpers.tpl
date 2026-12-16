{{- define "jalon.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "jalon.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else if contains (include "jalon.name" .) .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name (include "jalon.name" .) | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}

{{- define "jalon.labels" -}}
helm.sh/chart: {{ printf "%s-%s" .Chart.Name .Chart.Version }}
app.kubernetes.io/name: {{ include "jalon.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end -}}

{{- define "jalon.selectorLabels" -}}
app.kubernetes.io/name: {{ include "jalon.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "jalon.image" -}}
{{ .Values.image.repository }}:{{ .Values.image.tag | default .Chart.AppVersion }}
{{- end -}}

{{- define "jalon.secretName" -}}
{{- .Values.secrets.existingSecret | default (printf "%s-secrets" (include "jalon.fullname" .)) -}}
{{- end -}}

{{- define "jalon.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- .Values.serviceAccount.name | default (include "jalon.fullname" .) -}}
{{- else -}}
{{- .Values.serviceAccount.name | default "default" -}}
{{- end -}}
{{- end -}}

{{- define "jalon.postgresPassword" -}}
{{- $existing := lookup "v1" "Secret" .Release.Namespace (printf "%s-postgresql" (include "jalon.fullname" .)) -}}
{{- if .Values.postgresql.password -}}
{{- .Values.postgresql.password -}}
{{- else if $existing -}}
{{- index $existing.data "password" | b64dec -}}
{{- else -}}
{{- randAlphaNum 32 -}}
{{- end -}}
{{- end -}}

{{/* Environment shared by every role. */}}
{{- define "jalon.env" -}}
- name: JALON_EDITION
  value: {{ .Values.config.edition | quote }}
- name: JALON_PUBLIC_URL
  value: {{ .Values.config.publicUrl | quote }}
- name: SMTP_FROM
  value: {{ .Values.config.smtpFrom | quote }}
{{- with .Values.config.allowSignup }}
- name: JALON_ALLOW_SIGNUP
  value: {{ . | quote }}
{{- end }}
{{- with .Values.config.blockPrivateTargets }}
- name: JALON_BLOCK_PRIVATE_TARGETS
  value: {{ . | quote }}
{{- end }}
- name: DATABASE_URL
  valueFrom:
    secretKeyRef: { name: {{ include "jalon.secretName" . }}, key: DATABASE_URL }
- name: SMTP_URL
  valueFrom:
    secretKeyRef: { name: {{ include "jalon.secretName" . }}, key: SMTP_URL, optional: true }
- name: METRICS_TOKEN
  valueFrom:
    secretKeyRef: { name: {{ include "jalon.secretName" . }}, key: METRICS_TOKEN, optional: true }
{{- range $k, $v := .Values.config.extraEnv }}
- name: {{ $k }}
  value: {{ $v | quote }}
{{- end }}
{{- end -}}

{{- define "jalon.podSecurity" -}}
securityContext:
  {{- toYaml .Values.podSecurityContext | nindent 2 }}
{{- with .Values.imagePullSecrets }}
imagePullSecrets:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- end -}}
