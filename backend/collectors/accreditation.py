from datetime import datetime, timedelta
import hashlib
import logging
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from backend.collectors.http import CollectionError, CollectorClient, allow_url
from backend.collectors.parsing import normalize
from backend.validators.models import AccreditationStatus, Model

MINISTRY = "https://mv.gov.cz/zakon-o-nakladani-se-zbranemi-v-nekt-pripadech-ovlivnujicich-vnitrni-poradek-nebo-bezpecnost-cr"
HOSTS = ["mv.gov.cz", "www.mv.gov.cz"]
LOGGER = logging.getLogger(__name__)


class AccreditationCheck(Model):
    status: AccreditationStatus = AccreditationStatus()
    digest: str | None = None


def register_url(body: bytes, base_url: str) -> str:
    page = BeautifulSoup(body, "html.parser")
    links = {
        urljoin(base_url, str(link["href"])) for link in page.select("a[href]")
        if "prehled drzitelu akreditaci" in normalize(link.get_text(" ", strip=True))
    }
    if len(links) != 1:
        raise CollectionError("Official accreditation register link is missing or ambiguous")
    return allow_url(links.pop(), HOSTS)


def refresh_accreditation(client: CollectorClient, previous: AccreditationCheck, now: datetime, *, force: bool = False) -> AccreditationCheck:
    current = previous.status
    interval = timedelta(days=1) if current.available else timedelta(hours=1)
    if not force and current.last_attempt_at and now - current.last_attempt_at < interval:
        return previous
    try:
        page = client.fetch(MINISTRY, HOSTS)
        url = register_url(page.body or b"", page.url)
        document = client.fetch(url, HOSTS)
        if not document.body or not document.body.startswith(b"%PDF-"):
            raise CollectionError("Official accreditation register is not a PDF")
        digest = hashlib.sha256(document.body).hexdigest()
        changed = previous.digest is not None and (digest != previous.digest or str(current.url) != url)
        return AccreditationCheck(digest=digest, status=AccreditationStatus(
            url=url, last_attempt_at=now, last_checked_at=now, available=True,
            change_detected_at=now if changed else current.change_detected_at,
        ))
    except CollectionError as error:
        LOGGER.warning("Accreditation register check failed: %s", error)
        status = current.model_copy(update={"last_attempt_at": now, "available": False})
        return previous.model_copy(update={"status": status})
