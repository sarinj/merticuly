from django.urls import path

from . import settings_views, views

urlpatterns = [
    path("settings/", settings_views.SettingsView.as_view()),
    path("settings/pieces/", settings_views.CreatePiece.as_view()),
    path("settings/pieces/<slug:key>/", settings_views.EditPiece.as_view()),
    path("settings/pieces/<slug:key>/recipe/", settings_views.EditRecipe.as_view()),
    path("settings/stations/", settings_views.CreateStation.as_view()),
    path("settings/stations/<int:key>/", settings_views.EditStation.as_view()),
    path("settings/pools/", settings_views.CreatePool.as_view()),
    path("settings/pools/<slug:key>/", settings_views.EditPool.as_view()),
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
