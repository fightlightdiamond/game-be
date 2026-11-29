variable "kubeconfig_path" {
  description = "Kubeconfig of the cluster that receives the release."
  type        = string
  default     = "~/.kube/config"
}

variable "kube_context" {
  description = "Context inside the kubeconfig. minikube is the local cluster."
  type        = string
  default     = "minikube"
}

variable "namespace" {
  description = "Namespace of the game-be release."
  type        = string
  default     = "default"
}
