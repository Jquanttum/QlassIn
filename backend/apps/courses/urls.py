from django.urls import path

from . import views

urlpatterns = [
    path("", views.course_collection, name="course-collection"),
    path("<uuid:course_id>/", views.course_detail, name="course-detail"),
    path("<uuid:course_id>/roster/", views.roster_collection, name="roster-collection"),
    path("<uuid:course_id>/roster/import/", views.roster_import, name="roster-import"),
    path("<uuid:course_id>/roster/<uuid:entry_id>/", views.roster_entry_detail, name="roster-entry"),
]
