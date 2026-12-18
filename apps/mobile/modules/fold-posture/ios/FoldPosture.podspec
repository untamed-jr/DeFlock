require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

# The iPhone Duo hinge APIs (UIHingeInteraction, UIHinge, UIView.reservedRegions) need the
# iOS 27.1 SDK. Xcode 27.0 already ships Swift 6.4 with the iOS 27.0 SDK, so `#if compiler(>=6.4)`
# alone would still try to compile them there. Detect the SDK at `pod install` time (on the same
# machine that builds) and only then define FOLD_POSTURE_HINGE_SDK. If detection fails, the flag
# is left out and the module reports `unknown` posture.
# (A lambda, not a `def`: CocoaPods evaluates podspecs inside its own module, where a top-level
# method defined here is not callable.)
ios_sdk_version = lambda do
  version = `xcrun --sdk iphoneos --show-sdk-version 2>/dev/null`.strip
  version.empty? ? nil : Gem::Version.new(version)
rescue StandardError
  nil
end

sdk = ios_sdk_version.call
hinge_sdk = !sdk.nil? && sdk >= Gem::Version.new('27.1')
swift_conditions = hinge_sdk ? '$(inherited) FOLD_POSTURE_HINGE_SDK' : '$(inherited)'

Pod::Spec.new do |s|
  s.name           = 'FoldPosture'
  s.version        = package['version']
  s.summary        = package['description']
  s.description    = package['description']
  s.license        = package['license']
  s.author         = 'Sightroute contributors'
  s.homepage       = 'https://github.com/untamed-jr/sightroute'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
    'SWIFT_ACTIVE_COMPILATION_CONDITIONS' => swift_conditions
  }

  s.source_files = "**/*.{h,m,mm,swift}"
end
