from django.urls import path

from . import views

urlpatterns = [
    path("search/", views.institution_search, name="institution-search"),
    path("<uuid:institution_id>/", views.institution_detail, name="institution-detail"),
    path("<uuid:institution_id>/departments/", views.department_list, name="department-list"),
    path("<uuid:institution_id>/members/", views.InstitutionMemberList.as_view(), name="institution-members"),
]
