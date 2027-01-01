# Rebuilds Matinee.xcodeproj from the files in these folders: `gem install xcodeproj && ruby project.rb`
require 'xcodeproj'
Dir.chdir(__dir__)
project = Xcodeproj::Project.new('Matinee.xcodeproj')
settings = {
  'TVOS_DEPLOYMENT_TARGET' => '17.0', 'SDKROOT' => 'appletvos', 'TARGETED_DEVICE_FAMILY' => '3', 'SWIFT_VERSION' => '5.0',
  'GENERATE_INFOPLIST_FILE' => 'YES', 'CODE_SIGN_STYLE' => 'Automatic', 'MARKETING_VERSION' => '1.0', 'CURRENT_PROJECT_VERSION' => '1',
}
app = project.new_target(:application, 'Matinee', :tvos, '17.0', nil, :swift)
tests = project.new_target(:ui_test_bundle, 'MatineeUITests', :tvos, '17.0', nil, :swift)
tests.add_dependency(app)
main = project.main_group.new_group('Matinee', 'Matinee')
%w[App Core].each do |folder|
  group = main.new_group(folder, folder)
  Dir["Matinee/#{folder}/*.swift"].sort.each { |f| app.source_build_phase.add_file_reference(group.new_file(File.basename(f))) }
end
app.resources_build_phase.add_file_reference(main.new_file('Assets.xcassets'))
main.new_file('Info.plist')
ui = project.main_group.new_group('UITests', 'UITests')
Dir['UITests/*.swift'].sort.each { |f| tests.source_build_phase.add_file_reference(ui.new_file(File.basename(f))) }
app.build_configurations.each do |c|
  c.build_settings.merge!(settings, 'PRODUCT_BUNDLE_IDENTIFIER' => 'app.gatefold.matinee', 'PRODUCT_NAME' => 'Matinee', 'INFOPLIST_FILE' => 'Matinee/Info.plist',
                          'ASSETCATALOG_COMPILER_APPICON_NAME' => 'App Icon & Top Shelf Image', 'INFOPLIST_KEY_CFBundleDisplayName' => 'Matinee')
end
tests.build_configurations.each do |c|
  c.build_settings.merge!(settings, 'PRODUCT_BUNDLE_IDENTIFIER' => 'app.gatefold.matinee.uitests', 'PRODUCT_NAME' => 'MatineeUITests', 'TEST_TARGET_NAME' => 'Matinee')
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.configure_with_targets(app, tests)
scheme.save_as(project.path, 'Matinee', true)
