#!/usr/bin/env python3
from pathlib import Path
import json
import unittest
import yaml

ROOT = Path(__file__).resolve().parents[1]
RIDER = ROOT.name == 'piki-rider'

def load(name):
    return yaml.load((ROOT / '.github/workflows' / name).read_text(), Loader=yaml.BaseLoader)

class FirebaseWorkflowTests(unittest.TestCase):
    def test_release_restores_repo_secret_before_native_build(self):
        workflow = load('android.yml')
        steps = workflow['jobs']['signed-release' if RIDER else 'android']['steps']
        firebase = next(i for i, s in enumerate(steps) if 'scripts/firebase-android.mjs required' in s.get('run', ''))
        build = next(i for i, s in enumerate(steps) if 'bundleRelease' in s.get('run', ''))
        sync = next(i for i, s in enumerate(steps) if 'cap sync android' in s.get('run', ''))
        self.assertLess(firebase, sync)
        self.assertLess(firebase, build)
        self.assertEqual(steps[firebase]['env']['FIREBASE_GOOGLE_SERVICES_JSON'], '${{ secrets.FIREBASE_GOOGLE_SERVICES_JSON }}')
        self.assertNotIn('|| true', steps[firebase]['run'])
        self.assertNotIn('continue-on-error', steps[firebase])
        self.assertIn('test-firebase-android.mjs', json.dumps(steps))
        self.assertIn('test-firebase-workflows.py', json.dumps(steps))

    def test_pr_secretless_debug_not_release(self):
        workflow = load('android.yml')
        if RIDER:
            pr = json.dumps(workflow['jobs']['pr-compile'])
            self.assertNotIn('secrets.', pr)
            self.assertNotIn('bundleRelease', pr)
            self.assertIn('assembleDebug', pr)
            debug = json.dumps(load('android-debug.yml'))
            self.assertIn('firebase-android.mjs optional', debug)
            self.assertNotIn('bundleRelease', debug)
        else:
            steps = workflow['jobs']['android']['steps']
            config = next(s for s in steps if 'firebase-android.mjs required' in s.get('run', ''))
            self.assertIn('"$GITHUB_EVENT_NAME" = "pull_request"', config['run'])
            self.assertIn('firebase-android.mjs optional', config['run'])
            debug = next(s for s in steps if 'assembleDebug' in s.get('run', ''))
            self.assertEqual(debug['if'], "github.event_name == 'pull_request'")
            for name in ['Restore upload keystore', 'Build release bundle', 'Verify bundle']:
                step = next(s for s in steps if s.get('name') == name)
                self.assertEqual(step['if'], "github.event_name != 'pull_request'")
            artifact = next(s for s in steps if s.get('uses', '').startswith('actions/upload-artifact'))
            self.assertEqual(artifact['if'], "github.event_name != 'pull_request'")

    def test_no_private_configuration_in_artifacts_or_logs(self):
        workflow = load('android.yml')
        text = json.dumps(workflow)
        for job in workflow['jobs'].values():
            for step in job['steps']:
                if step.get('uses', '').startswith('actions/upload-artifact'):
                    self.assertNotIn('google-services.json', step['with']['path'])
                    self.assertNotIn('**', step['with']['path'])
                self.assertNotIn('echo "$FIREBASE_GOOGLE_SERVICES_JSON"', step.get('run', ''))
        self.assertNotIn('signingConfigs.debug', text)

    def test_publisher_and_existing_release_protected(self):
        if RIDER:
            steps = load('play-publish.yml')['jobs']['publish']['steps']
            publisher = next(s for s in steps if s.get('uses', '').startswith('r0adkll/upload-google-play'))
            self.assertEqual(publisher['with']['track'], 'internal')
            self.assertEqual(publisher['with']['status'], 'draft')
            text = json.dumps(load('android.yml')['jobs']['signed-release'])
            self.assertIn('--verify-aab', text)
            self.assertIn('PIKI_EXPECTED_UPLOAD_CERT_SHA256', text)
            self.assertIn('PIKI_PLAY_MAX_VERSION_CODE', text)
        else:
            steps = load('android.yml')['jobs']['android']['steps']
            verify = next(s for s in steps if s.get('name') == 'Verify bundle')
            self.assertIn("grep -q 'jar verified'", verify['run'])
            release = next(s for s in steps if s.get('name') == 'Publish AAB as GitHub release asset')
            self.assertNotIn('--clobber', release['run'])
            self.assertIn('El tag de release ya existe', release['run'])
            publisher = next(s for s in steps if s.get('uses', '').startswith('r0adkll/upload-google-play'))
            self.assertEqual(publisher['with']['track'], "${{ inputs.track || 'internal' }}")
            self.assertEqual(publisher['with']['status'], "${{ inputs.status || 'completed' }}")

if __name__ == '__main__':
    unittest.main()
