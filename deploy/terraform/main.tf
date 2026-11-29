provider "helm" {
  kubernetes {
    config_path    = pathexpand(var.kubeconfig_path)
    config_context = var.kube_context
  }
}

resource "helm_release" "game_be" {
  name             = "game-be"
  chart            = "${path.module}/../helm/game-be"
  namespace        = var.namespace
  create_namespace = false
  wait             = true
  timeout          = 900

  set {
    name  = "namespace"
    value = var.namespace
  }
}

resource "helm_release" "monitoring" {
  name             = "monitoring"
  chart            = "${path.module}/../helm/monitoring"
  namespace        = var.namespace
  create_namespace = false
  wait             = true
  timeout          = 600

  set {
    name  = "namespace"
    value = var.namespace
  }
}
