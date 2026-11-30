import UIKit
import Capacitor
import AppTrackingTransparency

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        // Present the App Tracking Transparency prompt from the native lifecycle.
        // iOS only shows the dialog while the app is ACTIVE, which this callback
        // guarantees - asking from the webview at page-load is too early and the prompt
        // is silently skipped. (Under UIScene, AppDelegate.applicationDidBecomeActive is
        // no longer called, so it lives here.) A short delay lets the launch UI settle;
        // the .notDetermined guard means it asks once (iOS enforces once-per-install too).
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
            if ATTrackingManager.trackingAuthorizationStatus == .notDetermined {
                ATTrackingManager.requestTrackingAuthorization { _ in }
            }
        }
    }
}
