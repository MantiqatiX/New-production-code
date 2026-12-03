import unittest

from app.main import app, health_live, root


class HealthEndpointTests(unittest.IsolatedAsyncioTestCase):
    async def test_liveness_returns_ok(self):
        self.assertEqual(await health_live(), {"status": "ok"})

    async def test_root_returns_service_and_docs_metadata(self):
        response = await root()
        self.assertEqual(response["service"], app.title)
        self.assertEqual(response["docs"], "/docs")


if __name__ == "__main__":
    unittest.main()
