from django.urls import path

from . import views

urlpatterns = [
    path("operators/", views.OperatorDirectoryView.as_view()),
    path("resources/movements/", views.StockMovementView.as_view()),
    path("resources/adjust/", views.StockAdjustmentView.as_view()),
    path("dashboard/summary/", views.DashboardView.as_view()),
    path("pipeline/", views.PipelineView.as_view()),
    path("orders/", views.OrdersView.as_view()),
    path("orders/<slug:order_code>/", views.OrderView.as_view()),
    path("resources/analytics/", views.AnalyticsView.as_view()),
    path("resources/ledger/", views.LedgerView.as_view()),
    path("resources/replenish/", views.ReplenishView.as_view()),
    path("orders/<slug:order_code>/start-step/", views.StartStepView.as_view()),
    path("orders/<slug:order_code>/return-to-queue/", views.ReturnToQueueView.as_view()),
    path("orders/<slug:order_code>/complete-step/", views.CompleteStepView.as_view()),
    path("orders/<slug:order_code>/hold/", views.HoldOrderView.as_view()),
    path("orders/<slug:order_code>/resolve-hold/", views.ResolveHoldView.as_view()),
]
