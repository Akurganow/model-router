import os
import tempfile
import types
import unittest
from unittest import mock

from support import CONSTANTS, REAL_HERMES, FakeCtx, fake_api, good_settings, make_router, submodule, task

hermes_api = submodule("hermes_api")


@unittest.skipUnless(REAL_HERMES, "the real Hermes modules do not import here")
class DefaultRouteMatchesHermesTest(unittest.TestCase):
    """Our skip route equals the route of Hermes's bundled default backend."""

    CONFIGS = (
        {},
        {
            "model": "m",
            "provider": "p",
            "base_url": "http://localhost:1",
            "api_key": "cfg-sentinel",
        },
        {"reasoning_effort": "high", "api_mode": "chat_completions", "service_tier": "fast"},
        {"instructions": "be brief", "toolsets": "web"},
        {
            "request_overrides": {"a": 1},
            "fallback_providers": ["x"],
            "unknown_key": 3,
            "backend": "default",
        },
    )

    def test_default_route(self):
        from agent.delegation_provider import ROUTE_KEYS
        from agent.delegation_registry import get_active_provider

        hermes = get_active_provider({})
        router = make_router(api=fake_api(secrets={}))  # no key: every task takes the default route
        for config in self.CONFIGS:
            with self.subTest(config):
                expected = {
                    k: v for k, v in hermes.route_task(task(), config).items() if k in ROUTE_KEYS
                }
                ours = {
                    k: v
                    for k, v in router.route(task(), config).items()
                    if k in ROUTE_KEYS and k != "label"
                }
                self.assertEqual(ours, expected)


@unittest.skipUnless(REAL_HERMES, "the real Hermes modules do not import here")
class TaskParametersOnHermesTest(unittest.TestCase):
    """Hermes takes every declared parameter, shows it to the model and hands its value over."""

    CONFIG = {"backend": CONSTANTS["backend"]}

    def setUp(self):
        from agent.delegation_registry import _registry

        # No key: a scored task skips at once and starts no Node.
        self.router = make_router(api=fake_api(secrets={}))
        provider_class = submodule("provider").ModelRouterProvider
        self.provider = provider_class(FakeCtx(good_settings()), router=self.router)
        _registry.register(self.provider)
        self.addCleanup(_registry.restore_registration, self.provider.name, self.provider, None)

    def routes(self, *tasks):
        from agent.subagents.routes import resolve_task_routes

        parent = types.SimpleNamespace(
            session_id="root", model="parent-model", provider="openrouter", request_overrides={}
        )
        with mock.patch.object(self.router, "route", wraps=self.router.route) as route:
            routes, error = resolve_task_routes(list(tasks), self.CONFIG, parent)
        self.assertIsNone(error)
        return routes, [call.args[0] for call in route.call_args_list]

    def test_no_declared_name_is_refused_or_reserved(self):
        from agent.delegation_provider import RESERVED_TASK_PARAMETERS
        from agent.subagents.routes import schema_extension

        params, addendum = schema_extension(self.CONFIG)
        self.assertEqual(params, CONSTANTS["taskParameters"])
        self.assertEqual(addendum, CONSTANTS["delegationAddendum"])
        self.assertFalse(set(params) & RESERVED_TASK_PARAMETERS)

    def test_the_tool_schema_carries_the_parameters_and_the_addendum(self):
        from tools import delegate_task_tool  # The import registers delegate_task.
        from tools.registry import registry

        home = tempfile.TemporaryDirectory()
        self.addCleanup(home.cleanup)
        with open(os.path.join(home.name, "config.yaml"), "w", encoding="utf-8") as config:
            config.write("delegation:\n  backend: " + CONSTANTS["backend"] + "\n")
        with mock.patch.dict(os.environ, {"HERMES_HOME": home.name}):
            definition = registry.get_definitions({"delegate_task"})[0]["function"]
        properties = definition["parameters"]["properties"]["tasks"]["items"]["properties"]
        for name, declared in CONSTANTS["taskParameters"].items():
            self.assertEqual(properties[name], declared)
        self.assertTrue(definition["description"].endswith("\n" + CONSTANTS["delegationAddendum"]))

    def test_the_values_reach_route_task(self):
        _, payloads = self.routes(
            {"goal": "g", "description": "find the config file", "reasoning_effort": "high"},
            {"goal": "g", "level": 1},
        )
        self.assertEqual(
            payloads,
            [
                {
                    "goal": "g",
                    "context": None,
                    "index": 0,
                    "description": "find the config file",
                    "reasoning_effort": "high",
                },
                {"goal": "g", "context": None, "index": 1, "level": 1},
            ],
        )

    def test_hermes_refuses_a_value_off_an_enum_before_route_task(self):
        routes, payloads = self.routes(
            {"goal": "g", "reasoning_effort": "max"}, {"goal": "g", "level": "2"}
        )
        self.assertIn("'reasoning_effort' must be one of", routes[0].error)
        self.assertIn("'level' must be one of", routes[1].error)
        self.assertEqual(payloads, [])

    def test_hermes_lets_a_boolean_level_through_and_the_router_ignores_it(self):
        routes, payloads = self.routes({"goal": "g", "level": True})
        self.assertIs(payloads[0]["level"], True)
        self.assertIsNone(routes[0].error)
        self.assertEqual(routes[0].label, CONSTANTS["skips"]["keyUnset"])

    def test_hermes_refuses_an_undeclared_name(self):
        routes, payloads = self.routes({"goal": "g", "priority": "p1"})
        self.assertIn("does not take 'priority'", routes[0].error)
        self.assertEqual(payloads, [])


@unittest.skipUnless(REAL_HERMES, "the real Hermes modules do not import here")
class HermesApiOnHermesTest(unittest.TestCase):
    """Each Hermes function the shim calls keeps the name and the shape the shim uses.

    The live functions import lazily and some swallow errors, so only a call on
    the real Hermes shows a rename."""

    VARIABLE = "MODEL_ROUTER_PROBE_VARIABLE"

    def test_get_secret_reads_a_variable_and_returns_none_for_an_absent_one(self):
        api = hermes_api.live_api()
        with mock.patch.dict(os.environ, {self.VARIABLE: "probe-value"}):
            self.assertEqual(api.get_secret(self.VARIABLE), "probe-value")
        self.assertIsNone(api.get_secret(self.VARIABLE))

    def test_find_node_matches_hermes_and_names_a_file_or_nothing(self):
        # The shim's wrapper turns any error into None, so the test calls Hermes directly too.
        from hermes_constants import find_node_executable

        found = find_node_executable("node")
        self.assertTrue(found is None or os.path.isfile(found), found)
        self.assertEqual(hermes_api.live_api().find_node(), found)


if __name__ == "__main__":
    unittest.main()
