"""Catalog fields for the webpush notification strategy."""

from ...catalog_field import CatalogField

LABEL = "Web Push (PWA)"

FIELDS = [
    CatalogField.define(
        "note",
        label="Device subscriptions",
        kind="text",
        required=False,
        help_text=(
            "Subscriptions are managed in Notifications → Delivery "
            "(Enable on this device). This channel fans out to those browsers."
        ),
    ),
]
